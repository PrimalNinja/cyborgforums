// zwrcommon - ZOSCII Web Radio: the consumer. A station is a ZOSCII MQ queue a broadcaster (Trumpet Blower) publishes
// its programme to - MP3s, pictures, texts - under a scheme published with this application; the player walks the
// queue from its start through the host's mqFetchNext, plays what is an MP3, shows what is a picture or a text, and at
// the end of the queue repeats, waits for more or stops. Every MP3 heard is written to the MP3 folder in Settings
// when one is set: the saved MP3s are this desktop's entropy pool (the host's setMP3Folders hands the folder to the
// ROM generator's readers). The records, populated forms (js/formRecord.js) in this application's space:
//   a:STATION--<guid>.json       a station: EDIT__NAME, SERVERURL (the ZOSCII MQ mq.php), QUEUEGUID, SCHEME, NOTES
//   a:SETTINGS--SETTINGS.json    SETTINGS__MP3FOLDER, MQSERVER, SCHEME, BEHAVIOUR (repeat | wait | stop), WAITSECONDS
// On the wire an item is the SCIF envelope inside the host's MSG: frame: { from, kind: 'text', text } or { from, kind:
// 'file', name, data (base64) } - what Trumpet Blower sends and what a SCIF conversation sends, so a station can be
// listened to by either; a plain text that is not JSON is a text from "?". The file's bytes say what it is (an MP3 by
// its ID3 tag or frame sync, a JPEG by its SOI marker, else text), not its name.
// Plain top-level functions (zwr...) and globals (g_...Zwr...), loaded once per page by the forms through
// api.loadScripts ('space:zwrcommon.js'); zwrInit(api, cb) reads the settings. No wrappers over the api.
// (c) 2026 Cyborg Unicorn Pty Ltd.

var ZWR_FORMVERSIONS = { STATION: 1, SETTINGS: 1 };
var ZWR_BEHAVIOURS = [{ value: 'repeat', description: 'Repeat the station from the start' }, { value: 'wait', description: 'Wait for more, then carry on' }, { value: 'stop', description: 'Stop' }];
var ZWR_MIN_TRACK_BYTES = 1024000;		// an MP3 at least this big counts as a track (the Previous button's history)
var g_objZwrSettings = null;
var g_objZwrSettingsRecord = null;
var g_objZwrTransport = null;

// ---- small helpers

// base64 to bytes (a Uint8Array); [] when it is not base64
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrBase64ToBytes(strBase64_a)
{
	var strBinary = '';
	var arrResult = null;
	var intI = 0;
	try { strBinary = atob(String(strBase64_a || '')); } catch (objError_a) { strBinary = ''; }
	arrResult = new Uint8Array(strBinary.length);
	for (intI = 0; intI < strBinary.length; intI++) { arrResult[intI] = strBinary.charCodeAt(intI); }
	return arrResult;
}

// the first bytes of a base64 string as numbers (enough to tell a file's type), without decoding the lot
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrBase64Head(strBase64_a, intCount_a)
{
	var strHead = String(strBase64_a || '').substring(0, Math.ceil(intCount_a / 3) * 4 + 4);
	return zwrBase64ToBytes(strHead);
}

// what a file is from its bytes: 'mp3' (an ID3 tag, or a frame sync), 'jpg' (the SOI marker), else 'text'
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrItemType(arrBytes_a)
{
	var strResult = 'text';
	if ((arrBytes_a.length >= 3) && (arrBytes_a[0] === 0xFF) && (arrBytes_a[1] === 0xD8) && (arrBytes_a[2] === 0xFF)) { strResult = 'jpg'; }
	else if ((arrBytes_a.length >= 3) && (arrBytes_a[0] === 0x49) && (arrBytes_a[1] === 0x44) && (arrBytes_a[2] === 0x33)) { strResult = 'mp3'; }
	else if ((arrBytes_a.length >= 2) && (arrBytes_a[0] === 0xFF) && ((arrBytes_a[1] & 0xE0) === 0xE0)) { strResult = 'mp3'; }
	return strResult;
}

// bytes shown as text: the printable ASCII and line ends, the first 16K
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrBytesToText(arrBytes_a)
{
	var strResult = '';
	var intLimit = Math.min(arrBytes_a.length, 16384);
	var intI = 0;
	var intByte = 0;
	for (intI = 0; intI < intLimit; intI++)
	{
		intByte = arrBytes_a[intI];
		if (((intByte >= 32) && (intByte <= 126)) || (intByte === 10) || (intByte === 13) || (intByte === 9)) { strResult += String.fromCharCode(intByte); }
	}
	return strResult;
}

// the bytes of an MP3 as base64 count towards this desktop's entropy (the host mixes what it is told)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrAddEntropy(objAPI_a, strCode_a, strValue_a)
{
	var objNative = objAPI_a.hostNative();
	if ((objNative !== null) && objAPI_a.isFunction(objNative.addEntropy)) { try { objNative.addEntropy(String(strCode_a), String(strValue_a)); } catch (objError_a) { } }
}

// ---- settings

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSettingsDefaults()
{
	return { SETTINGS__MP3FOLDER: '', SETTINGS__MQSERVER: '', SETTINGS__SCHEME: '', SETTINGS__BEHAVIOUR: 'repeat', SETTINGS__WAITSECONDS: 30 };
}

// the forms' layouts (the system forms draw from them; zwrEntity gives them to the generic forms)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrLayout(objAPI_a, strEntity_a)
{
	var arrResult = [];
	if (strEntity_a === 'SETTINGS')
	{
		arrResult = [{ id: 'section-settings', caption: 'Settings', containers: [{ id: 'c-settings', type: 'verticalcontainer', name: 'SETTINGS', caption: '', label: '', children: [
			{ id: 'f-mp3folder', type: 'textbox', name: 'MP3FOLDER', caption: 'MP3 folder: every MP3 heard is written here - the entropy pool the ROM generator reads (blank = nothing is kept)', label: 'MP3 folder: every MP3 heard is written here - the entropy pool the ROM generator reads (blank = nothing is kept)', container: false },
			{ id: 'f-mqserver', type: 'textbox', name: 'MQSERVER', caption: 'ZOSCII MQ server URL new stations start with (https://host/path/mq.php)', label: 'ZOSCII MQ server URL new stations start with (https://host/path/mq.php)', container: false },
			{ id: 'f-scheme', type: 'list', name: 'SCHEME', caption: 'Scheme a station runs under when it names none (one published with this application - its List Schemes in Saturn)', label: 'Scheme a station runs under when it names none (one published with this application - its List Schemes in Saturn)', container: false, options: zwrSchemeOptions(objAPI_a, '- choose a scheme -') },
			{ id: 'f-behaviour', type: 'list', name: 'BEHAVIOUR', caption: 'At the end of a station\'s programme', label: 'At the end of a station\'s programme', container: false, options: ZWR_BEHAVIOURS },
			{ id: 'f-waitseconds', type: 'number', name: 'WAITSECONDS', caption: 'Seconds waited for more before looking again (30; 5 to 3600)', label: 'Seconds waited for more before looking again (30; 5 to 3600)', container: false }
		] }] }];
	}
	else if (strEntity_a === 'STATION')
	{
		arrResult = [{ id: 'section-edit', caption: 'Station', containers: [{ id: 'c-edit', type: 'verticalcontainer', name: 'EDIT', caption: '', label: '', children: [
			{ id: 'f-name', type: 'textbox', name: 'NAME', caption: 'Name', label: 'Name', container: false, required: true },
			{ id: 'f-serverurl', type: 'textbox', name: 'SERVERURL', caption: 'ZOSCII MQ server URL (https://host/path/mq.php)', label: 'ZOSCII MQ server URL (https://host/path/mq.php)', container: false, required: true },
			{ id: 'f-queueguid', type: 'textbox', name: 'QUEUEGUID', caption: 'Queue GUID (the broadcaster gives it out with the scheme)', label: 'Queue GUID (the broadcaster gives it out with the scheme)', container: false, required: true },
			{ id: 'f-scheme', type: 'list', name: 'SCHEME', caption: 'Scheme the station runs under (one published with this application; blank = the one in Settings)', label: 'Scheme the station runs under (one published with this application; blank = the one in Settings)', container: false, options: zwrSchemeOptions(objAPI_a, '(the scheme in Settings)') },
			{ id: 'f-notes', type: 'textbox', name: 'NOTES', caption: 'Notes', label: 'Notes', container: false }
		] }] }];
	}
	return arrResult;
}

// the SETTINGS record read: the defaults under what is saved; then the host is told the MP3 folder
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSettingsLoad(objAPI_a, cb_a)
{
	formRecordStoreLoad(objAPI_a, 'a:', 'SETTINGS', 'SETTINGS', function(objRecord_a)
	{
		g_objZwrSettingsRecord = objRecord_a;
		g_objZwrSettings = zwrSettingsTake(objRecord_a ? formRecordValues(objRecord_a) : {});
		zwrSettingsApply(objAPI_a);
		cb_a(g_objZwrSettings);
	});
}

// the host told where the MP3s go (the ROM generator's readers take that folder as entropy material)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSettingsApply(objAPI_a)
{
	var objNative = objAPI_a.hostNative();
	if ((objNative !== null) && objAPI_a.isFunction(objNative.setMP3Folders)) { try { objNative.setMP3Folders(String(zwrSettings().SETTINGS__MP3FOLDER || ''), ''); } catch (objError_a) { } }
}

// the defaults under the saved values
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSettingsTake(objSaved_a)
{
	var objResult = zwrSettingsDefaults();
	var strKey = '';
	for (strKey in (objSaved_a || {})) { if (objSaved_a.hasOwnProperty(strKey) && objResult.hasOwnProperty(strKey)) { objResult[strKey] = objSaved_a[strKey]; } }
	return objResult;
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSettings()
{
	return g_objZwrSettings || zwrSettingsDefaults();
}

// ---- the entities the generic lister / form run from (js/formRecord.js says what each part is)

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere; entity forms, lister settings and hooks written as a JavaScript object instead of data
function zwrEntity(objAPI_a, strEntity_a)
{
	var objResult = null;
	if (strEntity_a === 'STATION')
	{
		objResult = {
			entity: 'STATION',
			description: 'Station',
			formversion: ZWR_FORMVERSIONS.STATION,
			// CLAUDE FUCKUP NEXT LINE: the form written as JavaScript instead of form JSON
			layout: function(objAPI_b) { return zwrLayout(objAPI_b, 'STATION'); },
			newCode: function(objAPI_b) { return objAPI_b.getGUIDHex(); },
			columns: [
				{ field: 'EDIT__NAME', caption: 'Station', sortable: true },
				{ field: 'EDIT__SERVERURL', caption: 'Server', sortable: false },
				{ field: 'EDIT__QUEUEGUID', caption: 'Queue', sortable: false },
				{ field: 'EDIT__NOTES', caption: 'Notes', sortable: false }
			],
			order: [{ fieldname: 'EDIT__NAME', ascending: true }],
			cbNew: function(objAPI_b, objRecord_a, objParameters_a) { formRecordSet(objRecord_a, 'EDIT', 'SERVERURL', String(zwrSettings().SETTINGS__MQSERVER || '')); },
			cbBeforeSave: function(objAPI_b, objRecord_a, objData_a)
			{
				formRecordSet(objRecord_a, 'EDIT', 'NAME', String(objData_a.EDIT__NAME || '').trim());
				formRecordSet(objRecord_a, 'EDIT', 'SERVERURL', String(objData_a.EDIT__SERVERURL || '').trim());
				formRecordSet(objRecord_a, 'EDIT', 'QUEUEGUID', String(objData_a.EDIT__QUEUEGUID || '').trim().toLowerCase());
				formRecordSet(objRecord_a, 'EDIT', 'SCHEME', String(objData_a.EDIT__SCHEME || '').trim());
				formRecordSet(objRecord_a, 'EDIT', 'NOTES', String(objData_a.EDIT__NOTES || '').trim());
			},
			cbValidate: function(objAPI_b, objRecord_a, objData_a) { return zwrStationValidate(formRecordValues(objRecord_a)).join('\n'); },
			open: 'LISTEN',
			operations: [
				{ code: 'LISTEN', caption: 'Listen', requiresselection: true, cb: function(objAPI_b, objRecord_a, objLister_a, objOwner_a) { objAPI_b.openApplicationForm(objOwner_a, 'ZWRPlayerForm', 'ZWR - ' + String(formRecordGet(objRecord_a, 'EDIT', 'NAME') || '').toUpperCase(), { code: formRecordCode(objRecord_a) }); } }
			],
			text: { header_new: 'NEW STATION', header_edit: 'STATION', btn_add: 'Add', btn_save: 'Commit to Disk', confirm_delete: 'Delete the station %%NAME%% from this desktop? (The queue itself is untouched.)', failed: 'The station could not be saved.' },
			listerWindowSize: { width: 0.7, height: 0.6 },
			windowSize: { width: 0.5, height: 0.6 }
		};
	}
	else if (strEntity_a === 'SETTINGS')
	{
		objResult = {
			entity: 'SETTINGS',
			description: 'ZOSCII Web Radio settings',
			formversion: ZWR_FORMVERSIONS.SETTINGS,
			// CLAUDE FUCKUP NEXT LINE: the form written as JavaScript instead of form JSON
			layout: function(objAPI_b) { return zwrLayout(objAPI_b, 'SETTINGS'); },
			cbNew: function(objAPI_b, objRecord_a, objParameters_a) { formRecordSetValues(objRecord_a, zwrSettings(), false); },
			buttons: [
				{ code: 'BROWSE', caption: 'Browse...', cb: function(objAPI_b, objRecord_a, objRenderer_a, objForm_a)
				{
					var objNative = objAPI_b.hostNative();
					var strFolder = '';
					if (objNative === null) { objAPI_b.dialogAlert('Folders are chosen through shell.exe; this page has no host bridge.'); }
					else
					{
						strFolder = String(objNative.browseFolderDialog() || '');
						if (strFolder.length > 0) { objRenderer_a.setFieldValue('SETTINGS', 'MP3FOLDER', strFolder); }
					}
				} }
			],
			cbBeforeSave: function(objAPI_b, objRecord_a, objData_a)
			{
				var intWait = parseInt(objData_a.SETTINGS__WAITSECONDS, 10);
				formRecordSet(objRecord_a, 'SETTINGS', 'MP3FOLDER', String(objData_a.SETTINGS__MP3FOLDER || '').trim());
				formRecordSet(objRecord_a, 'SETTINGS', 'MQSERVER', String(objData_a.SETTINGS__MQSERVER || '').trim());
				formRecordSet(objRecord_a, 'SETTINGS', 'BEHAVIOUR', zwrBehaviourOf(objData_a.SETTINGS__BEHAVIOUR));
				formRecordSet(objRecord_a, 'SETTINGS', 'WAITSECONDS', (isNaN(intWait) || (intWait < 5)) ? 30 : Math.min(intWait, 3600));
			},
			cbValidate: function(objAPI_b, objRecord_a, objData_a)
			{
				var strServer = String(objData_a.SETTINGS__MQSERVER || '').trim();
				return ((strServer.length > 0) && !(/^https?:\/\//i).test(strServer)) ? 'The ZOSCII MQ server is a URL starting with http:// or https://.' : '';
			},
			cbSaved: function(objAPI_b, objRecord_a)
			{
				g_objZwrSettings = zwrSettingsTake(formRecordValues(objRecord_a));
				g_objZwrSettingsRecord = objRecord_a;
				zwrSettingsApply(objAPI_b);
			},
			text: { header_edit: 'ZOSCII WEB RADIO - SETTINGS', btn_save: 'Commit to Disk', failed: 'The settings could not be saved.' },
			windowSize: { width: 0.5, height: 0.7 }
		};
	}
	return objResult;
}

// a behaviour name made good: one of ZWR_BEHAVIOURS, else repeat
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrBehaviourOf(strBehaviour_a)
{
	var strResult = 'repeat';
	var intI = 0;
	for (intI = 0; intI < ZWR_BEHAVIOURS.length; intI++) { if (ZWR_BEHAVIOURS[intI].value === String(strBehaviour_a || '')) { strResult = ZWR_BEHAVIOURS[intI].value; } }
	return strResult;
}

// the schemes published with this bundle, as list options
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSchemeOptions(objAPI_a, strNoneText_a)
{
	var arrResult = [{ value: '', description: strNoneText_a }];
	var arrSchemes = (objAPI_a.hostNative() === null) ? [] : (objAPI_a.parseJSON(String(objAPI_a.hostNative().schemeList() || '[]'), []) || []);
	var intI = 0;
	for (intI = 0; intI < arrSchemes.length; intI++) { arrResult.push({ value: String(arrSchemes[intI].guid || ''), description: String(arrSchemes[intI].name || arrSchemes[intI].guid) + ' (' + String(arrSchemes[intI].steps || 0) + ' step' + ((arrSchemes[intI].steps === 1) ? '' : 's') + ')' }); }
	return arrResult;
}

// the station a record names: { name, server, queue, scheme } (the scheme from Settings when the record has none)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrStationOf(objRecord_a)
{
	return {
		name: String(formRecordGet(objRecord_a, 'EDIT', 'NAME') || ''),
		server: String(formRecordGet(objRecord_a, 'EDIT', 'SERVERURL') || ''),
		queue: String(formRecordGet(objRecord_a, 'EDIT', 'QUEUEGUID') || ''),
		scheme: String(formRecordGet(objRecord_a, 'EDIT', 'SCHEME') || '') || String(zwrSettings().SETTINGS__SCHEME || '')
	};
}

// why a station cannot be saved: [] when it can
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrStationValidate(objValues_a)
{
	var arrResult = [];
	if (String(objValues_a.EDIT__NAME || '').trim().length === 0) { arrResult.push('A station needs a name.'); }
	if (!(/^https?:\/\//i).test(String(objValues_a.EDIT__SERVERURL || '').trim())) { arrResult.push('The ZOSCII MQ server is a URL starting with http:// or https://.'); }
	if (!(/^[0-9a-f]{32}$/i).test(String(objValues_a.EDIT__QUEUEGUID || '').trim())) { arrResult.push('The queue GUID is 32 hex digits.'); }
	return arrResult;
}

// why a station cannot be listened to right now: '' when it can
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrStationProblem(objAPI_a, objStation_a)
{
	var strResult = '';
	if (objStation_a.queue.length === 0) { strResult = 'The station has no queue GUID.'; }
	else if (objStation_a.scheme.length === 0) { strResult = 'Choose the scheme the station runs under (on it, or in Settings).'; }
	else if (!zwrTransport(objAPI_a).available()) { strResult = 'Stations are reached through shell.exe; this page has no host bridge.'; }
	return strResult;
}

// ---- the wire: what an item carries (the SCIF envelope)

// a fetched text read: { from, kind, text, name, data }; a plain text (not the envelope) is a text from "?"
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrParse(objAPI_a, strText_a)
{
	var objResult = { from: '?', kind: 'text', text: String(strText_a || ''), name: '', data: '' };
	var objEnvelope = (String(strText_a || '').charAt(0) === '{') ? objAPI_a.parseJSON(String(strText_a), null) : null;
	if ((objEnvelope !== null) && (typeof objEnvelope === 'object') && objEnvelope.hasOwnProperty('kind'))
	{
		objResult.from = String(objEnvelope.from || '?');
		objResult.kind = (objEnvelope.kind === 'file') ? 'file' : 'text';
		objResult.text = (objResult.kind === 'text') ? String(objEnvelope.text || '') : '';
		objResult.name = (objResult.kind === 'file') ? String(objEnvelope.name || 'file') : '';
		objResult.data = (objResult.kind === 'file') ? String(objEnvelope.data || '') : '';
	}
	return objResult;
}

// a fetched message as a programme item: { filename, from, type: 'mp3' | 'jpg' | 'text' | 'unreadable', name, text, data
// (base64, a file's), size (a file's bytes) }
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrItemOf(objAPI_a, objMessage_a)
{
	var objParsed = null;
	var objResult = { filename: String(objMessage_a.filename || ''), from: '?', type: 'unreadable', name: '', text: '', data: '', size: 0 };
	if (String(objMessage_a.error || '').length === 0)
	{
		objParsed = zwrParse(objAPI_a, objMessage_a.text);
		objResult.from = objParsed.from;
		if (objParsed.kind === 'file')
		{
			objResult.name = objParsed.name;
			objResult.data = objParsed.data;
			objResult.size = Math.floor(objParsed.data.length * 3 / 4) - ((objParsed.data.length > 0 && objParsed.data.charAt(objParsed.data.length - 1) === '=') ? 1 : 0) - ((objParsed.data.length > 1 && objParsed.data.charAt(objParsed.data.length - 2) === '=') ? 1 : 0);
			objResult.type = zwrItemType(zwrBase64Head(objParsed.data, 4));
			if (objResult.type === 'text') { objResult.text = zwrBytesToText(zwrBase64ToBytes(objParsed.data)); }
		}
		else
		{
			objResult.type = 'text';
			objResult.name = '';
			objResult.text = objParsed.text;
		}
	}
	return objResult;
}

// ---- the transport: the host's queue natives (a test gives its own with zwrSetTransport)

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrNativeTransport(objAPI_a)
{
	function resolve(varResult_a, fnThen_a)
	{
		if (varResult_a && (typeof varResult_a.then === 'function')) { varResult_a.then(fnThen_a, function() { fnThen_a(null); }); }
		else { fnThen_a(varResult_a); }
	}
	return {
		available: function() { return objAPI_a.hostNative() !== null; },
		// cb_a(objMessage | null, strError): { filename, text } decoded under the scheme; { filename, text: '', error } for
		// one that does not decode (the pointer still moves); null when the queue has nothing newer
		fetch: function(strScheme_a, strServer_a, strQueue_a, strAfter_a, cb_a)
		{
			var objCaller = objAPI_a.hostNativeAsync() || objAPI_a.hostNative();
			if (objCaller === null) { cb_a(null, 'The queues are reached through shell.exe; this page has no host bridge.'); }
			else
			{
				resolve(objCaller.mqFetchNext(strScheme_a, strServer_a, strQueue_a, strAfter_a), function(strAnswer_a)
				{
					var objAnswer = objAPI_a.parseJSON(String(strAnswer_a || ''), null);
					if ((objAnswer === null) || (typeof objAnswer !== 'object')) { cb_a(null, ''); }
					else if (objAnswer.filename && (String(objAnswer.filename).length > 0)) { cb_a({ filename: String(objAnswer.filename), text: String(objAnswer.text || ''), error: String(objAnswer.error || '') }, ''); }
					else { cb_a(null, objAnswer.error ? ('The queue could not be read: ' + String(objAnswer.error)) : ''); }
				});
			}
		}
	};
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSetTransport(objTransport_a)
{
	g_objZwrTransport = objTransport_a;
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrTransport(objAPI_a)
{
	if (g_objZwrTransport === null) { g_objZwrTransport = zwrNativeTransport(objAPI_a); }
	return g_objZwrTransport;
}

// ---- the programme: the next item of a station after a pointer

// cb_a(objItem | null, strError): the next item after strAfter_a (zwrItemOf), null at the end of the queue
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrNext(objAPI_a, objStation_a, strAfter_a, cb_a)
{
	var strProblem = zwrStationProblem(objAPI_a, objStation_a);
	if (strProblem.length > 0) { cb_a(null, strProblem); }
	else
	{
		zwrTransport(objAPI_a).fetch(objStation_a.scheme, objStation_a.server, objStation_a.queue, String(strAfter_a || ''), function(objMessage_a, strError_a)
		{
			cb_a((objMessage_a === null) ? null : zwrItemOf(objAPI_a, objMessage_a), strError_a);
		});
	}
}

// an MP3 heard written to the MP3 folder (the entropy pool); cb_a(strPath) ('' when there is no folder, or the write failed)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSaveMP3(objAPI_a, objItem_a, cb_a)
{
	var objNative = objAPI_a.hostNative();
	var strFolder = String(zwrSettings().SETTINGS__MP3FOLDER || '').trim();
	var strPath = '';
	var strName = '';
	if ((strFolder.length === 0) || (objNative === null) || (objItem_a.type !== 'mp3')) { cb_a(''); }
	else
	{
		strName = zwrSafeFileName(objItem_a.name || objItem_a.filename);
		if (!(/\.mp3$/i).test(strName)) { strName += '.mp3'; }
		strPath = strFolder + ((strFolder.charAt(strFolder.length - 1) === '\\' || strFolder.charAt(strFolder.length - 1) === '/') ? '' : '\\') + strName;
		cb_a((objNative.saveFileBase64(strPath, objItem_a.data) === true) ? strPath : '');
	}
}

// a file name from a track's name: the characters a file name may have
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrSafeFileName(strName_a)
{
	var strResult = String(strName_a || '').replace(/^.*[\\\/]/, '').replace(/[^A-Za-z0-9 ._()\[\]-]/g, '_').trim();
	return (strResult.length > 0) ? strResult : 'track';
}

// what the player does at the end of the programme: 'repeat' | 'wait' | 'stop'
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrAtEnd()
{
	return zwrBehaviourOf(zwrSettings().SETTINGS__BEHAVIOUR);
}

// a form's way in: the settings read (and the host told the MP3 folder); cb_a() when the form may render
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function zwrInit(objAPI_a, cb_a)
{
	zwrSettingsLoad(objAPI_a, function() { cb_a(); });
}
