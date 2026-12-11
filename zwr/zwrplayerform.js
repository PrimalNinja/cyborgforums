// ZWRPlayerForm - one station playing: the programme walked from the start of its queue (zwrcommon.js fetches and
// tells what each item is), an MP3 played with the bars dancing and the progress squares lit, a picture or a text
// shown for a while, then the next; Previous / Pause / Next / Stop, and what happens at the end of the programme
// (repeat, wait for more, stop - the choice from Settings, changeable here for this listening). Every MP3 heard goes
// to the MP3 folder when Settings name one. Parameters: { code: the STATION record's code }.
// Ported from the companion Chat's frmRadioPlayer, on the scheme-based queue natives.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ZWRPlayerForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_blnClosed = false;
	var m_objStationRecord = null;
	var m_objStation = null;
	var m_objPlayer = null;			// the <audio>
	var m_strObjectURL = '';		// the track's blob URL
	var m_strImageURL = '';			// the picture's blob URL
	var m_blnPlaying = false;
	var m_blnPaused = false;
	var m_strPointer = '';			// the queue file the last item came from ('' = the start)
	var m_arrHistory = [];			// the pointers the played tracks were fetched after (Previous walks back through them)
	var m_blnFetching = false;
	var m_blnFetchAgain = false;
	var m_intShowTimer = 0;			// a picture or a text shown for ZWR_SHOW_SECONDS before the next item
	var m_intWaitTimer = 0;
	var m_intWaitLeft = 0;
	var m_objAudioContext = null;
	var m_objAnalyser = null;
	var m_objSourceNode = null;
	var m_arrBars = [];
	var m_arrSquares = [];
	var m_intAnimation = 0;
	var ZWR_BARS = 32;
	var ZWR_SQUARES = 30;
	var ZWR_SHOW_SECONDS = 5;

	function atEnd()
	{
		var strBehaviour = zwrBehaviourOf(String(api.element('#' + m_strFormID, '.ge-zwrbehaviour').val() || ''));
		if (!m_blnPlaying) { doNothing(); }
		else if (strBehaviour === 'repeat') { m_strPointer = ''; m_arrHistory = []; setStatus('The programme starts again'); fetchNext(); }
		else if (strBehaviour === 'wait') { startWait(); }
		else { stop('Stopped: the end of the programme'); }
	}

	function build()
	{
		var strHTML = '';
		var intI = 0;
		strHTML += '<div class="gs-formroot ge-zwrroot">';
		strHTML += '<div class="gs-formbar ge-formbar"><div class="gs-formstatus ge-formstatus"></div><button type="button" class="btn btn-primary ge-zwrprevious">Previous</button><button type="button" class="btn btn-primary ge-zwrpause">Pause</button><button type="button" class="btn btn-primary ge-zwrnext">Next</button><button type="button" class="btn btn-primary ge-zwrstop">Stop</button><select class="ge-zwrbehaviour" style="margin-left: 6px;">';
		for (intI = 0; intI < ZWR_BEHAVIOURS.length; intI++) { strHTML += '<option value="' + ZWR_BEHAVIOURS[intI].value + '">' + escapeHTML(ZWR_BEHAVIOURS[intI].description) + '</option>'; }
		strHTML += '</select></div>';
		strHTML += '<div class="ge-zwrhead" style="padding: 6px 10px; font-weight: bold;">NOW PLAYING: ' + escapeHTML(m_objStation.name) + '</div>';
		strHTML += '<div class="ge-zwrnow" style="padding: 0 10px 6px 10px; min-height: 1.4em;"></div>';
		strHTML += '<div class="ge-zwrbars" style="display: flex; align-items: flex-end; gap: 2px; height: 44px; padding: 0 10px;"></div>';
		strHTML += '<div class="ge-zwrsquares" style="display: flex; gap: 2px; padding: 6px 10px;"></div>';
		strHTML += '<div class="gs-formfill ge-zwrshow" style="padding: 6px 10px; overflow: auto;"><div class="ge-zwrimage"></div><div class="ge-zwrtext"></div></div>';
		strHTML += '<audio class="ge-zwraudio" preload="auto" style="display: none;"></audio>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		api.element('#' + m_strFormID, '.ge-zwrbehaviour').val(zwrAtEnd());
		for (intI = 0; intI < ZWR_BARS; intI++) { api.element('#' + m_strFormID, '.ge-zwrbars').append('<div class="ge-zwrbar" style="flex: 1 1 0; height: 4px; background: #FFD700;"></div>'); }
		for (intI = 0; intI < ZWR_SQUARES; intI++) { api.element('#' + m_strFormID, '.ge-zwrsquares').append('<div class="ge-zwrsquare" data-square="' + intI + '" style="flex: 1 1 0; height: 10px; background: #444; cursor: pointer;"></div>'); }
		m_arrBars = api.element('#' + m_strFormID, '.ge-zwrbar').toArray();
		m_arrSquares = api.element('#' + m_strFormID, '.ge-zwrsquare').toArray();
		m_objPlayer = api.element('#' + m_strFormID, '.ge-zwraudio')[0];
		m_objPlayer.onended = m_objThis.Player_onEnded;
		m_objPlayer.ontimeupdate = m_objThis.Player_onTimeUpdate;
		api.element('#' + m_strFormID, '.ge-zwrprevious').on('click', m_objThis.Previous_onClick);
		api.element('#' + m_strFormID, '.ge-zwrpause').on('click', m_objThis.Pause_onClick);
		api.element('#' + m_strFormID, '.ge-zwrnext').on('click', m_objThis.Next_onClick);
		api.element('#' + m_strFormID, '.ge-zwrstop').on('click', m_objThis.Stop_onClick);
		api.element('#' + m_strFormID, '.ge-zwrsquares').on('click', '.ge-zwrsquare', m_objThis.Square_onClick);
	}

	function clearTimers()
	{
		if (m_intShowTimer !== 0) { clearTimeout(m_intShowTimer); m_intShowTimer = 0; }
		if (m_intWaitTimer !== 0) { clearInterval(m_intWaitTimer); m_intWaitTimer = 0; }
	}

	function doNothing()
	{
	}

	function escapeHTML(strText_a)
	{
		return String(strText_a === undefined || strText_a === null ? '' : strText_a).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	}

	// the next item after the pointer taken and shown; one fetch at a time, another asked for while one runs follows it
	function fetchNext()
	{
		var strAfter = m_strPointer;
		if (m_blnFetching) { m_blnFetchAgain = true; }
		else if (m_blnPlaying && !m_blnClosed)
		{
			m_blnFetching = true;
			clearTimers();
			setStatus('Loading the next item...');
			zwrNext(api, m_objStation, strAfter, function(objItem_a, strError_a)
			{
				m_blnFetching = false;
				if (m_blnClosed || !m_blnPlaying) { doNothing(); }
				else if (m_blnFetchAgain) { m_blnFetchAgain = false; fetchNext(); }
				else if (strError_a.length > 0) { stop(strError_a); }
				else if (objItem_a === null) { atEnd(); }
				else
				{
					m_strPointer = objItem_a.filename;
					if (objItem_a.type === 'mp3') { m_arrHistory.push(strAfter); playMP3(objItem_a); }
					else if (objItem_a.type === 'jpg') { showJPG(objItem_a); }
					else if (objItem_a.type === 'text') { showText(objItem_a); }
					else { setStatus('[an item not readable under this scheme]'); showNext(); }
				}
			});
		}
	}

	function light(intPercent_a)
	{
		var intLit = Math.floor((intPercent_a / 100) * ZWR_SQUARES);
		var intI = 0;
		for (intI = 0; intI < m_arrSquares.length; intI++) { m_arrSquares[intI].style.background = (intI < intLit) ? '#FFD700' : '#444'; }
	}

	function playMP3(objItem_a)
	{
		var objBlob = null;
		var objPromise = null;
		if (m_strObjectURL.length > 0) { URL.revokeObjectURL(m_strObjectURL); m_strObjectURL = ''; }
		objBlob = new Blob([zwrBase64ToBytes(objItem_a.data)], { type: 'audio/mpeg' });
		m_strObjectURL = URL.createObjectURL(objBlob);
		m_objPlayer.src = m_strObjectURL;
		api.element('#' + m_strFormID, '.ge-zwrnow').text('Playing: ' + (objItem_a.name || objItem_a.filename) + ((objItem_a.from.length > 0 && objItem_a.from !== '?') ? ' - ' + objItem_a.from : ''));
		setStatus('Playing...');
		light(0);
		setupBars();
		if ((m_objAudioContext !== null) && (m_objAudioContext.state === 'suspended')) { m_objAudioContext.resume(); }
		zwrAddEntropy(api, 'MP3_BYTES', String(objItem_a.size));
		zwrSaveMP3(api, objItem_a, function(strPath_a) { if (strPath_a.length > 0) { api.setStatus(m_strFormID, 'Kept ' + strPath_a); } });
		objPromise = m_objPlayer.play();
		if (objPromise && objPromise['catch']) { objPromise['catch'](function() { if (!m_blnClosed) { setStatus('Playback error'); showNext(); } }); }
	}

	function setStatus(strText_a)
	{
		api.setStatus(m_strFormID, strText_a);
		api.element('#' + m_strFormID, '.ge-formstatus').text(strText_a);
	}

	// the bars fed by an analyser over the audio element (made once; the browser allows one source per element)
	function setupBars()
	{
		var objContext = window.AudioContext || window.webkitAudioContext;
		if ((m_objAudioContext === null) && objContext)
		{
			try
			{
				m_objAudioContext = new objContext();
				m_objAnalyser = m_objAudioContext.createAnalyser();
				m_objAnalyser.fftSize = 64;
				m_objSourceNode = m_objAudioContext.createMediaElementSource(m_objPlayer);
				m_objSourceNode.connect(m_objAnalyser);
				m_objAnalyser.connect(m_objAudioContext.destination);
			}
			catch (objError_a) { m_objAnalyser = null; }
		}
		if ((m_objAnalyser !== null) && (m_intAnimation === 0)) { m_intAnimation = window.requestAnimationFrame(updateBars); }
	}

	// a picture shown (the text of the last one stays); the next item after a while
	function showJPG(objItem_a)
	{
		var objBlob = new Blob([zwrBase64ToBytes(objItem_a.data)], { type: 'image/jpeg' });
		if (m_strImageURL.length > 0) { URL.revokeObjectURL(m_strImageURL); m_strImageURL = ''; }
		m_strImageURL = URL.createObjectURL(objBlob);
		api.element('#' + m_strFormID, '.ge-zwrimage').html('<img src="' + m_strImageURL + '" style="max-width: 100%;" alt="" />');
		api.element('#' + m_strFormID, '.ge-zwrnow').text('Picture: ' + (objItem_a.name || objItem_a.filename));
		setStatus('Showing a picture...');
		showNext();
	}

	// the next item after a while (a picture or a text has been shown; an unreadable item skipped)
	function showNext()
	{
		clearTimers();
		m_intShowTimer = setTimeout(function() { m_intShowTimer = 0; if (m_blnPlaying && !m_blnPaused) { fetchNext(); } }, ZWR_SHOW_SECONDS * 1000);
	}

	function showText(objItem_a)
	{
		api.element('#' + m_strFormID, '.ge-zwrtext').html('<pre style="white-space: pre-wrap; font-family: monospace;">' + escapeHTML(objItem_a.text) + '</pre>');
		api.element('#' + m_strFormID, '.ge-zwrnow').text('Text: ' + (objItem_a.name || objItem_a.filename) + ((objItem_a.from.length > 0 && objItem_a.from !== '?') ? ' - ' + objItem_a.from : ''));
		setStatus('Showing a text...');
		showNext();
	}

	function startWait()
	{
		clearTimers();
		m_intWaitLeft = parseInt(zwrSettings().SETTINGS__WAITSECONDS, 10) || 30;
		setStatus('Waiting ' + m_intWaitLeft + 's for more...');
		m_intWaitTimer = setInterval(function()
		{
			m_intWaitLeft -= 1;
			setStatus('Waiting ' + m_intWaitLeft + 's for more...');
			if (m_intWaitLeft <= 0) { clearInterval(m_intWaitTimer); m_intWaitTimer = 0; if (m_blnPlaying && !m_blnPaused) { fetchNext(); } }
		}, 1000);
	}

	function stop(strStatus_a)
	{
		var intI = 0;
		m_blnPlaying = false;
		m_blnPaused = false;
		clearTimers();
		if (m_intAnimation !== 0) { window.cancelAnimationFrame(m_intAnimation); m_intAnimation = 0; }
		if (m_objPlayer !== null) { m_objPlayer.pause(); m_objPlayer.removeAttribute('src'); }
		if (m_strObjectURL.length > 0) { URL.revokeObjectURL(m_strObjectURL); m_strObjectURL = ''; }
		if (m_strImageURL.length > 0) { URL.revokeObjectURL(m_strImageURL); m_strImageURL = ''; }
		if ((m_objAudioContext !== null) && (m_objAudioContext.state !== 'closed')) { m_objAudioContext.suspend(); }
		for (intI = 0; intI < m_arrBars.length; intI++) { m_arrBars[intI].style.height = '4px'; }
		if (!m_blnClosed)
		{
			api.element('#' + m_strFormID, '.ge-zwrpause').text('Play');
			api.element('#' + m_strFormID, '.ge-zwrnow').text('');
			setStatus(strStatus_a);
		}
	}

	function updateBars()
	{
		var arrData = null;
		var intI = 0;
		m_intAnimation = 0;
		if ((m_objAnalyser !== null) && m_blnPlaying && !m_blnPaused && !m_blnClosed)
		{
			arrData = new Uint8Array(m_objAnalyser.frequencyBinCount);
			m_objAnalyser.getByteFrequencyData(arrData);
			for (intI = 0; (intI < m_arrBars.length) && (intI < arrData.length); intI++) { m_arrBars[intI].style.height = Math.max(4, (arrData[intI] / 255) * 40) + 'px'; }
			m_intAnimation = window.requestAnimationFrame(updateBars);
		}
	}

	// ---- element events

	this.Next_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		if (m_blnPlaying) { m_objPlayer.pause(); m_blnPaused = false; api.element('#' + m_strFormID, '.ge-zwrpause').text('Pause'); fetchNext(); }
	};

	this.Pause_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		if (!m_blnPlaying) { m_blnPlaying = true; m_blnPaused = false; api.element('#' + m_strFormID, '.ge-zwrpause').text('Pause'); fetchNext(); }
		else if (m_blnPaused) { m_blnPaused = false; api.element('#' + m_strFormID, '.ge-zwrpause').text('Pause'); if (String(m_objPlayer.src || '').length > 0) { m_objPlayer.play(); setupBars(); } else { fetchNext(); } }
		else { m_blnPaused = true; api.element('#' + m_strFormID, '.ge-zwrpause').text('Play'); m_objPlayer.pause(); clearTimers(); }
	};

	this.Player_onEnded = function(objEvent_a)
	{
		if (m_blnPlaying && !m_blnPaused) { fetchNext(); }
	};

	this.Player_onTimeUpdate = function(objEvent_a)
	{
		if (m_objPlayer.duration && !isNaN(m_objPlayer.duration)) { light((m_objPlayer.currentTime / m_objPlayer.duration) * 100); }
	};

	// back to the track before: the pointer it was fetched after
	this.Previous_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		if (m_blnPlaying && !m_blnFetching && (m_arrHistory.length > 0))
		{
			m_arrHistory.pop();
			m_strPointer = (m_arrHistory.length > 0) ? m_arrHistory.pop() : '';
			m_objPlayer.pause();
			fetchNext();
		}
	};

	this.Square_onClick = function(objEvent_a)
	{
		var intSquare = parseInt(api.element(this).attr('data-square'), 10) || 0;
		if (m_objPlayer.duration && !isNaN(m_objPlayer.duration)) { m_objPlayer.currentTime = (intSquare / ZWR_SQUARES) * m_objPlayer.duration; light((intSquare / ZWR_SQUARES) * 100); }
	};

	this.Stop_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		stop('Stopped');
	};

	// ---- form events

	this.Form_allowMultipleInstances = function() { return true; };
	this.Form_canClose = function() { return true; };
	this.Form_getWindowSize = function() { return { width: 0.45, height: 0.7 }; };
	this.Form_isDirty = function() { return false; };
	this.Form_onBeforeClose = function()
	{
		stop('');
		m_blnClosed = true;
		if ((m_objAudioContext !== null) && (m_objAudioContext.state !== 'closed')) { try { m_objAudioContext.close(); } catch (objError_a) { } }
	};
	this.Form_onBroadcast = function(strQueue_a, strMessage_a, objMessageData_a) { };
	this.Form_onClick = function() { };
	this.Form_onDblClick = function(objThis_a, objElement_a, objEvent_a) { };
	this.Form_onFocus = function(objParameters_a) { };
	this.Form_onLoad = function()
	{
		api.loadScripts(m_strFormID, [{ name: 'formRecordNew', url: (window.g_strJSDir || 'js/') + 'formRecord.js' }, { name: 'zwrInit', url: 'space:zwrcommon.js' }], function()
		{
			zwrInit(api, function()
			{
				formRecordStoreLoad(api, 'a:', 'STATION', String(m_objParameters.code || ''), function(objRecord_a)
				{
					var strProblem = '';
					if (m_blnClosed) { doNothing(); }
					else if (objRecord_a === null) { api.element('#' + m_strFormID, '.ge-formbody').html('<div style="padding: 20px;">That station is not on this desktop any more.</div>'); }
					else
					{
						m_objStationRecord = objRecord_a;
						m_objStation = zwrStationOf(objRecord_a);
						build();
						strProblem = zwrStationProblem(api, m_objStation);
						if (strProblem.length > 0) { api.element('#' + m_strFormID, '.ge-zwrpause').text('Play'); setStatus(strProblem); }
						else { m_blnPlaying = true; fetchNext(); }
					}
				});
			});
		});
	};
	this.Form_onResize = function(intWidth_a, intHeight_a) { };
	this.FormTitle_onClick = function() { };

	// for tests: where the player is
	this.getState = function()
	{
		return { playing: m_blnPlaying, paused: m_blnPaused, pointer: m_strPointer, history: m_arrHistory.slice(0) };
	};
}
