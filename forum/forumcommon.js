// forumcommon.js - what the Forum's windows share: the call to the forum's own server side ("app forum <operation>",
// app.php), the settings fetched once per page, the renderers brought in, wiki text made safe for a wiki field,
// attachments as wiki links, times as people read them, the browser's file picker, and a note to the other windows
// when something changed. Loaded once per page through api.loadScripts(..., { name: 'forumInit', url:
// 'space:forumcommon.js' }), then forumInit(api, cb). Plain functions and g_ globals, as the shell's libraries are. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.

var g_objForumSettings = null;		// { attachmentmax, attachmentkinds, pagesize, me: { username, alias, about }, keeper, unread }
var g_arrForumWatchers = [];		// windows told when something changed: fn({ type: 'post' | 'thread' | 'message' | 'contact' | 'profile' | 'board', from })
var g_objForumChatKeys = {};		// secured messages: the two pictures' ROMs per other member (login name, lower case), held in this page's memory only - never stored, never sent

var FORUM_FILEURL = String(window.location && window.location.href ? window.location.href : '').split('#')[0].split('?')[0].replace(/[^\/]*$/, '') + 'index.php?commandline=app%20forum%20file&p1=forum&p2=file&p3=';	// + guid: the file served to members (app.php forumOpFile); absolute, so the wiki's links and pictures take it

// ---- rich text: a post is written in the text editor control (rich mode) and kept as wiki text. forumWikiToRich
// gives the editor a post's wiki text as the HTML the wiki draws; forumRichToWiki reads what is in the editor back to
// wiki text (forumRichNodeToWiki, one node at a time). Only what the wiki has is carried: bold, headings, lists,
// links, code, rules, tables, the post's pictures, a change of direction - anything else comes through as its text

// ---- secured messages: a message between two members encoded on the page under two pictures only they hold (pictures
// they exchanged some other way). The scheme is the key login's - rolling hash + microBRICS (picture 1) + BRICS
// (picture 2), js/lss.js - with pictures of its own: nothing here touches the login's. The server keeps and passes on
// an address list it cannot read; the pictures and what they decode never leave the page

// a post's or message's attachments as a line of wiki links (pictures are already in the text where the author put them)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumAttachmentsWiki(arrAttachments_a)
{
	var strResult = '';
	var intI = 0;

	if (arrAttachments_a && (arrAttachments_a.length > 0))
	{
		strResult = '\n- - - -\n';
		for (intI = 0; intI < arrAttachments_a.length; intI++)
		{
			strResult += '[' + forumFileURL(arrAttachments_a[intI].guid) + '|' + String(arrAttachments_a[intI].name).replace(/[\[\]|]/g, '') + ' (' + forumSize(arrAttachments_a[intI].size) + ')]  ';
		}
	}

	return strResult;
}

// a window takes pictures dropped on it: fnFile_a(objFile) per file dropped (a file dropped beside it must not replace the page)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumBindDrop(objAPI_a, strFormID_a, fnFile_a)
{
	objAPI_a.element('#' + strFormID_a, '.ge-formbody').on('dragover', function(objEvent_a)
	{
		objEvent_a.preventDefault();
	});
	objAPI_a.element('#' + strFormID_a, '.ge-formbody').on('drop', function(objEvent_a)
	{
		var objTransfer = objEvent_a.originalEvent ? objEvent_a.originalEvent.dataTransfer : null;
		var intI = 0;

		objEvent_a.preventDefault();
		objEvent_a.stopPropagation();
		if (objTransfer && objTransfer.files)
		{
			for (intI = 0; intI < objTransfer.files.length; intI++)
			{
				fnFile_a(objTransfer.files[intI]);
			}
		}
	});
}

// "app forum <operation> [<p3>] [<r>]" with a JSON content; cb(objData, strError, objReply) - objData is the reply's
// content decoded (null when there is none or it is not JSON). Words travel in the content ({ words }), never on the line
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumCall(objAPI_a, strOperation_a, strP3_a, strR_a, objContent_a, cb_a)
{
	var strCommand = 'app forum ' + strOperation_a + ' ' + (strP3_a || '-') + ((strR_a && String(strR_a).length > 0) ? (' ' + strR_a) : '');

	objAPI_a.serverCommand(strCommand, (objContent_a === null || objContent_a === undefined) ? '' : JSON.stringify(objContent_a), function(objReply_a)
	{
		var objData = null;
		var strError = String(objReply_a.error || '');

		if ((strError.length === 0) && objReply_a.content && (String(objReply_a.content).length > 0))
		{
			objData = objAPI_a.parseJSON(String(objReply_a.content));
		}
		if (objAPI_a.isFunction(cb_a))
		{
			cb_a(objData, strError, objReply_a);
		}
	});
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumFileURL(strGuid_a)
{
	return FORUM_FILEURL + encodeURIComponent(String(strGuid_a));
}

// the renderers and the wiki library the page may not have yet, then the settings once per page; cb(strError)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumInit(objAPI_a, cb_a)
{
	var strJS = window.g_strJSDir || 'js/';
	var arrScripts = [];

	if (typeof window.formRenderer !== 'function')
	{
		arrScripts.push({ name: 'formRenderer', url: strJS + 'formRenderer.js' });
	}
	if (typeof window.listRenderer !== 'function')
	{
		arrScripts.push({ name: 'listRenderer', url: strJS + 'listRenderer.js' });
	}
	if (typeof window.cyborgWikiToHtml !== 'function')
	{
		arrScripts.push({ name: 'cyborgWikiToHtml', url: strJS + 'cyborgWiki.js' });
	}
	// secured messages use the shell's local security scheme (js/lss.js over js/zoscii.js); a page with the key login has both already
	if (typeof window.zschemeEncode !== 'function')
	{
		arrScripts.push({ name: 'zschemeEncode', url: strJS + 'zoscii.js' });
	}
	if (typeof window.lssEncode !== 'function')
	{
		arrScripts.push({ name: 'lssEncode', url: strJS + 'lss.js' });
	}

	objAPI_a.loadScripts('forum', arrScripts, function()
	{
		objAPI_a.loadStyle('forum.css', function()
		{
			if (g_objForumSettings !== null)
			{
				cb_a('');
			}
			else
			{
				forumCall(objAPI_a, 'settings', '', '', null, function(objData_a, strError_a)
				{
					if (objData_a !== null)
					{
						g_objForumSettings = objData_a;
					}
					cb_a(strError_a);
				});
			}
		});
	});
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumIsPicture(strKind_a)
{
	return (['jpg', 'jpeg', 'png', 'gif', 'webp'].indexOf(String(strKind_a).toLowerCase()) >= 0);
}

// a lister's request ({ parameters: offset, limit, search, order }) as the content the server's lists take: { offset,
// limit, search, order: [{ fieldname, ascending }] } - the server pages, searches and orders (app.php forumPage); none
// asked for: the first page of intLimit_a rows
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumListContent(objRequest_a, intLimit_a)
{
	var objResult = { offset: 0, limit: intLimit_a, search: '', order: [] };
	var objValues = {};
	var intI = 0;

	for (intI = 0; intI < ((objRequest_a && objRequest_a.parameters) ? objRequest_a.parameters.length : 0); intI++)
	{
		objValues[objRequest_a.parameters[intI].name] = objRequest_a.parameters[intI].value;
	}
	objResult.offset = parseInt(objValues.offset || '0', 10) || 0;
	objResult.limit = parseInt(objValues.limit || String(intLimit_a), 10) || intLimit_a;
	objResult.search = String(objValues.search || '');
	try
	{
		objResult.order = JSON.parse(objValues.order || '[]') || [];
	}
	catch (objError_a)
	{
		objResult.order = [];
	}

	return objResult;
}

// a page the server answered ({ items, offset, limit, total }) as the lister's response: its rows made from the items
// by the window (arrRows_a), its columns and toolbar
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumListResponse(objData_a, arrFields_a, arrRows_a, arrOperations_a)
{
	return {
		control: { offset: objData_a.offset, limit: objData_a.limit, total: objData_a.total, more: (objData_a.offset + objData_a.limit < objData_a.total) },
		operations: arrOperations_a,
		fields: arrFields_a,
		data: arrRows_a
	};
}

// other windows told something changed; each window's watcher decides what to redraw (objEvent_a.from is the teller)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumNotify(objEvent_a)
{
	var intI = 0;
	for (intI = 0; intI < g_arrForumWatchers.length; intI++)
	{
		g_arrForumWatchers[intI](objEvent_a);
	}
}

// a file picked from the browser and uploaded ahead of the post it will hang on (app forum attach): cb(objAttachment)
// with { guid, name, size, kind }, or nothing when the pick is cancelled; a refusal (size, kind) is the desktop's dialog
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumPickAndUpload(objAPI_a, cb_a)
{
	forumPickFile(objAPI_a, function(strName_a, strBase64_a, intSize_a)
	{
		if (intSize_a > g_objForumSettings.attachmentmax)
		{
			objAPI_a.dialogAlert('That file is ' + forumSize(intSize_a) + '; the limit here is ' + forumSize(g_objForumSettings.attachmentmax) + '.');
		}
		else
		{
			forumCall(objAPI_a, 'attach', '', '', { name: strName_a, data: strBase64_a }, function(objData_a, strError_a)
			{
				if (strError_a.length > 0)
				{
					objAPI_a.dialogAlert(strError_a);
				}
				else
				{
					cb_a(objData_a);
				}
			});
		}
	});
}

// a file picked from the browser: cb(name, base64, size)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumPickFile(objAPI_a, cb_a)
{
	var objInput = document.createElement('input');

	objInput.type = 'file';
	objInput.accept = '.' + String(g_objForumSettings.attachmentkinds).split(',').join(',.');
	objInput.style.display = 'none';
	objInput.onchange = function()
	{
		var objFile = objInput.files && objInput.files[0];
		var objReader = null;
		if (objFile)
		{
			objReader = new FileReader();
			objReader.onload = function()
			{
				var strResult = String(objReader.result || '');
				cb_a(objFile.name, strResult.substring(strResult.indexOf(',') + 1), objFile.size);
				document.body.removeChild(objInput);
			};
			objReader.readAsDataURL(objFile);
		}
		else
		{
			document.body.removeChild(objInput);
		}
	};
	document.body.appendChild(objInput);
	objInput.click();
}

// a picture picked from the browser as its bytes: cb(arrBytes, strName)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumPickPicture(cb_a)
{
	var objInput = document.createElement('input');

	objInput.type = 'file';
	objInput.accept = '.jpg,.jpeg,image/jpeg';
	objInput.style.display = 'none';
	objInput.onchange = function()
	{
		var objFile = objInput.files && objInput.files[0];
		if (objFile)
		{
			forumReadPicture(objFile, cb_a);
		}
		document.body.removeChild(objInput);
	};
	document.body.appendChild(objInput);
	objInput.click();
}

// a file's bytes: cb(arrBytes, strName)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumReadPicture(objFile_a, cb_a)
{
	var objReader = new FileReader();

	objReader.onload = function()
	{
		cb_a(new Uint8Array(objReader.result), String(objFile_a.name || 'picture'));
	};
	objReader.readAsArrayBuffer(objFile_a);
}

// one node of the editor as wiki text. Blocks (a line the browser made a div or p of, a heading, a list) are fenced
// with \u0001 ... \u0002, which forumRichToWiki turns into line ends
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumRichNodeToWiki(objNode_a)
{
	var strResult = '';
	var strTag = (objNode_a.nodeType === 1) ? String(objNode_a.tagName).toUpperCase() : '';
	var strClass = (objNode_a.nodeType === 1) ? (' ' + String(objNode_a.className || '') + ' ') : '';
	var strInner = '';
	var strText = '';
	var arrRows = null;
	var arrCells = null;
	var arrValues = null;
	var intI = 0;
	var intC = 0;

	if (objNode_a.nodeType === 3)
	{
		// (an ampersand typed is kept as one: the wiki draws the text as HTML)
		strResult = String(objNode_a.nodeValue).replace(/\u00a0/g, ' ').replace(/&/g, '&amp;');
	}
	else if (objNode_a.nodeType === 1)
	{
		strText = String(objNode_a.textContent).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
		if ((strTag !== 'UL') && (strTag !== 'OL') && (strTag !== 'TABLE') && (strTag !== 'PRE') && (strTag !== 'CODE'))
		{
			for (intI = 0; intI < objNode_a.childNodes.length; intI++)
			{
				strInner += forumRichNodeToWiki(objNode_a.childNodes[intI]);
			}
		}
		if (strTag === 'BR')
		{
			strResult = '\n';
		}
		else if ((strTag === 'H1') || (strClass.indexOf(' gecw-heading ') >= 0))
		{
			strResult = (strText.length > 0) ? ('\u0001=' + strText + '=\u0002') : '';
		}
		else if ((strTag === 'H2') || (strClass.indexOf(' gecw-subheading ') >= 0))
		{
			strResult = (strText.length > 0) ? ('\u0001==' + strText + '==\u0002') : '';
		}
		else if ((strTag === 'H3') || (strTag === 'H4') || (strTag === 'H5') || (strTag === 'H6') || (strClass.indexOf(' gecw-subsubheading ') >= 0))
		{
			strResult = (strText.length > 0) ? ('\u0001===' + strText + '===\u0002') : '';
		}
		else if ((strTag === 'B') || (strTag === 'STRONG') || (strClass.indexOf(' gecw-bold ') >= 0))
		{
			// the marks hug the words: a space taken into the bold stays outside them
			strResult = (strText.length > 0) ? (strInner.replace(/^(\s*)([\s\S]*?)(\s*)$/, '$1\'\'\'$2\'\'\'$3')) : strInner;
		}
		else if (strTag === 'HR')
		{
			strResult = '\u0001- - - -\u0002';
		}
		else if ((strTag === 'PRE') || (strTag === 'CODE'))
		{
			strResult = '<code>' + String(objNode_a.textContent) + '</code>';
		}
		else if (strTag === 'IMG')
		{
			strResult = (String(objNode_a.getAttribute('data-image') || '').length > 0) ? ('[[Image:' + String(objNode_a.getAttribute('data-image')) + '|' + String(objNode_a.getAttribute('alt') || '') + ']]') : '';
		}
		else if (strTag === 'A')
		{
			if (String(objNode_a.getAttribute('data-wiki') || '').length > 0)
			{
				strResult = '[[' + String(objNode_a.getAttribute('data-wiki')) + '|' + strText + ']]';
			}
			else if (/^https?:\/\//i.test(String(objNode_a.getAttribute('href') || '')))
			{
				strResult = '[' + String(objNode_a.getAttribute('href')) + '|' + ((strText.length > 0) ? strText : String(objNode_a.getAttribute('href'))) + ']';
			}
			else
			{
				strResult = strInner;
			}
		}
		else if ((strTag === 'UL') || (strTag === 'OL'))
		{
			arrRows = objNode_a.querySelectorAll('li');
			arrValues = [];
			for (intI = 0; intI < arrRows.length; intI++)
			{
				// an item is one line: what is in it (bold, a link) kept, its own lines run together
				strText = '';
				for (intC = 0; intC < arrRows[intI].childNodes.length; intC++)
				{
					strText += forumRichNodeToWiki(arrRows[intI].childNodes[intC]);
				}
				strText = strText.replace(/[\u0001\u0002\u00a0]/g, ' ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
				if (strText.length > 0)
				{
					arrValues.push(((strTag === 'UL') ? '* ' : '# ') + strText);
				}
			}
			strResult = (arrValues.length > 0) ? ('\u0001' + arrValues.join('\n') + '\u0002') : '';
		}
		else if (strTag === 'TABLE')
		{
			arrRows = objNode_a.querySelectorAll('tr');
			strResult = '\u0001{|\n';
			for (intI = 0; intI < arrRows.length; intI++)
			{
				arrCells = arrRows[intI].querySelectorAll('td, th');
				arrValues = [];
				for (intC = 0; intC < arrCells.length; intC++)
				{
					arrValues.push(String(arrCells[intC].textContent).replace(/\s+/g, ' ').replace(/^ | $/g, ''));
				}
				if (arrCells.length > 0)
				{
					strResult += ((intI > 0) ? '|-\n' : '') + ((String(arrCells[0].tagName).toUpperCase() === 'TH') ? ('! ' + arrValues.join(' !! ')) : ('| ' + arrValues.join(' || '))) + '\n';
				}
			}
			strResult += '|}\u0002';
		}
		else if (strClass.indexOf(' gecw-rtl ') >= 0)
		{
			strResult = '\u0001- - rtl - -\u0002\u0001' + strInner + '\u0002';
		}
		else if (strClass.indexOf(' gecw-ltr ') >= 0)
		{
			strResult = '\u0001- - ltr - -\u0002\u0001' + strInner + '\u0002';
		}
		else if ((strTag === 'DIV') || (strTag === 'P') || (strTag === 'BLOCKQUOTE') || (strTag === 'LI'))
		{
			// a line of its own; the <br> a browser keeps in an empty line is that line, not one more
			strResult = '\u0001' + strInner.replace(/\n$/, '') + '\u0002';
		}
		else if ((strTag !== 'SCRIPT') && (strTag !== 'STYLE'))
		{
			strResult = strInner;
		}
	}

	return strResult;
}

// what is in a rich text editor (its element) as wiki text
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumRichToWiki(objElement_a)
{
	var strResult = '';
	var intI = 0;

	if (objElement_a)
	{
		for (intI = 0; intI < objElement_a.childNodes.length; intI++)
		{
			strResult += forumRichNodeToWiki(objElement_a.childNodes[intI]);
		}
	}
	// the blocks' fences to line ends: one between a block and the next, one where a block meets loose text
	// (the line break the wiki draws after a block is that block's own line end)
	strResult = strResult.replace(/\u0001+/g, '\u0001').replace(/\u0002+/g, '\u0002').replace(/\u0002\n/g, '\u0002');
	strResult = strResult.replace(/^\u0001/, '').replace(/\u0002\u0001/g, '\n').replace(/\n\u0001/g, '\n').replace(/[\u0001\u0002]/g, '\n');
	strResult = strResult.replace(/[ \t]+\n/g, '\n').replace(/\n+$/, '');

	return strResult;
}

// wiki text as a wiki field may show it: HTML neutered (the server stores it so already; the page does it again), the
// wiki's own <code> blocks kept; the field's imageurl (FORUM_FILEURL) fetches the pictures ([[Image:guid|name]]).
// What is inside a code block is left as written: the wiki makes text of it itself (neutered here as well, a < in
// code was drawn as &lt;)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSafeWiki(strWiki_a)
{
	var strResult = String(strWiki_a || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/&lt;(\/?)code&gt;/gi, '<$1code>');

	strResult = strResult.replace(/<code>([\s\S]*?)<\/code>/gi, function(strMatch_a, strCode_a)
	{
		return '<code>' + strCode_a.replace(/&lt;/g, '<').replace(/&gt;/g, '>') + '</code>';
	});

	return strResult;
}

// the subject and text a secured message carries, under these ROMs; null when these are not its pictures
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSecureDecode(objRoms_a, strBase64_a)
{
	var objResult = null;
	var arrPlain = null;
	var objMessage = null;

	try
	{
		arrPlain = lssDecode(zbytesFromBase64(String(strBase64_a)), objRoms_a);
	}
	catch (objError)
	{
		arrPlain = null;
	}
	if (arrPlain !== null)
	{
		try
		{
			objMessage = JSON.parse(zbytesToString(arrPlain));
		}
		catch (objError2)
		{
			objMessage = null;
		}
		if ((objMessage !== null) && (typeof objMessage.text === 'string'))
		{
			objResult = { subject: String(objMessage.subject || ''), text: objMessage.text };
		}
	}

	return objResult;
}

// a subject and text as the secured message to send (base64), or null when the pictures cannot carry it
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSecureEncode(objRoms_a, strSubject_a, strText_a)
{
	var arrSealed = lssEncode(zbytesFromString(JSON.stringify({ subject: strSubject_a, text: strText_a })), objRoms_a);

	return (arrSealed !== null) ? zbytesToBase64(arrSealed) : null;
}

// the ROMs remembered for a member on this page ('' or unknown = null)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSecureKeys(strUser_a)
{
	var strKey = String(strUser_a || '').toLowerCase();

	return (strKey.length > 0 && g_objForumChatKeys.hasOwnProperty(strKey)) ? g_objForumChatKeys[strKey] : null;
}

// the ROMs remembered for a member while this page lives (null forgets them)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSecureRemember(strUser_a, objRoms_a)
{
	var strKey = String(strUser_a || '').toLowerCase();

	if (strKey.length > 0)
	{
		if (objRoms_a === null)
		{
			delete g_objForumChatKeys[strKey];
		}
		else
		{
			g_objForumChatKeys[strKey] = objRoms_a;
		}
	}
}

// two pictures as the ROMs of a secured chat: { roms, error }; the order given is the order used. Refused: a picture
// too small or too plain, the same picture twice, and the pair that opens a login this browser keeps
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSecureRoms(arrPicture1_a, arrPicture2_a)
{
	var objResult = { roms: null, error: '' };
	var objRoms = null;
	var arrProbe = null;
	var arrBack = null;

	if ((arrPicture1_a.length < LSS_PICTURE_MINBYTES) || (arrPicture2_a.length < LSS_PICTURE_MINBYTES))
	{
		objResult.error = 'A picture is too small to be a key (under ' + Math.floor(LSS_PICTURE_MINBYTES / 1024) + ' KB). Choose another.';
	}
	else if (zbytesEqual(arrPicture1_a, arrPicture2_a))
	{
		objResult.error = 'Two different pictures, please.';
	}
	else
	{
		objRoms = lssRoms(arrPicture1_a, arrPicture2_a);
		arrProbe = zrngBytes(64);
		arrBack = lssEncode(arrProbe, objRoms);
		arrBack = (arrBack !== null) ? lssDecode(arrBack, objRoms) : null;
		if ((arrBack === null) || !zbytesEqual(arrBack, arrProbe))
		{
			objResult.error = 'These pictures cannot be used as keys (too plain). Choose others.';
		}
		else if ((lssRecordFind(objRoms) !== null) || (lssRecordFind(lssRoms(arrPicture2_a, arrPicture1_a)) !== null))
		{
			// the pair that opens a login kept on this browser is not a chat's pair: a chat's pictures are shared with someone
			objResult.error = 'Those are login pictures on this computer. A secured chat needs two other pictures: ones you share with the other person and nobody else.';
		}
		else
		{
			objResult.roms = objRoms;
		}
	}

	return objResult;
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumSize(intBytes_a)
{
	var strResult = intBytes_a + ' bytes';
	if (intBytes_a >= 1048576)
	{
		strResult = (Math.round(intBytes_a / 104857.6) / 10) + ' MB';
	}
	else if (intBytes_a >= 1024)
	{
		strResult = Math.round(intBytes_a / 1024) + ' KB';
	}
	return strResult;
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumUnwatch(fnWatcher_a)
{
	var arrKept = [];
	var intI = 0;
	for (intI = 0; intI < g_arrForumWatchers.length; intI++)
	{
		if (g_arrForumWatchers[intI] !== fnWatcher_a)
		{
			arrKept.push(g_arrForumWatchers[intI]);
		}
	}
	g_arrForumWatchers = arrKept;
}

// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumWatch(fnWatcher_a)
{
	g_arrForumWatchers.push(fnWatcher_a);
}

// a server time (UTC "Y-m-d H:i:s") as people read it: "just now", "5 min ago", "3 h ago", "yesterday", else the date
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumWhen(strUTC_a)
{
	var strText = String(strUTC_a || '');
	var arrParts = strText.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
	var intThen = 0;
	var intDiff = 0;
	var strResult = strText;

	if (arrParts)
	{
		intThen = Date.UTC(parseInt(arrParts[1], 10), parseInt(arrParts[2], 10) - 1, parseInt(arrParts[3], 10), parseInt(arrParts[4], 10), parseInt(arrParts[5], 10), parseInt(arrParts[6], 10));
		intDiff = Math.floor((new Date().getTime() - intThen) / 1000);
		if (intDiff < 60)
		{
			strResult = 'just now';
		}
		else if (intDiff < 3600)
		{
			strResult = Math.floor(intDiff / 60) + ' min ago';
		}
		else if (intDiff < 86400)
		{
			strResult = Math.floor(intDiff / 3600) + ' h ago';
		}
		else if (intDiff < 172800)
		{
			strResult = 'yesterday';
		}
		else if (intDiff < 2592000)
		{
			strResult = Math.floor(intDiff / 86400) + ' days ago';
		}
		else
		{
			strResult = new Date(intThen).toLocaleDateString();
		}
	}

	return strResult;
}

// a post's wiki text as the HTML a rich text editor starts with: what the wiki draws (the post's pictures fetched
// as the wiki field fetches them)
// CLAUDE FUCKUP NEXT LINE: should be in an API somewhere
function forumWikiToRich(strWiki_a)
{
	var strResult = '';

	if (String(strWiki_a || '').length > 0)
	{
		if (typeof window.cyborgWikiToHtml === 'function')
		{
			strResult = window.cyborgWikiToHtml(forumSafeWiki(strWiki_a), '#', FORUM_FILEURL, []);
		}
		else
		{
			strResult = String(strWiki_a).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
		}
	}

	return strResult;
}
