// ForumBoardForm - a keeper adds or edits a board: code (letters and digits, names the folder), title, about - a
// record form laid out by formRenderer with the toolbar at the top (Close, Save dimmed until something changed).
// Parameters: { boards (the list as it is), code (the board edited; none = add), cbOnSaved(arrBoards) with the list
// as it should be written }. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumBoardForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_arrBoards = m_objParameters.boards || [];
	var m_strCode = String(m_objParameters.code || '');
	var m_blnClosed = false;
	var m_objFormRenderer = null;

	// ============================================================
	// PRIVATE
	// ============================================================

	function board()
	{
		var objResult = { code: '', title: '', about: '' };
		var intI = 0;
		for (intI = 0; intI < m_arrBoards.length; intI++)
		{
			if (m_arrBoards[intI].code === m_strCode)
			{
				objResult = m_arrBoards[intI];
			}
		}
		return objResult;
	}

	function layout()
	{
		var objBoard = board();
		return [{ id: 'section-board', caption: 'Board', containers: [{ id: 'container-board', type: 'verticalcontainer', name: 'BOARD', caption: 'Board', label: 'Board', children: [
			{ id: 'field-board-code', type: 'textbox', name: 'CODE', caption: 'Code', label: 'Code (letters, digits and dashes)', required: true, length: 30, value: objBoard.code, readonly: m_strCode.length > 0, container: false },
			{ id: 'field-board-title', type: 'textbox', name: 'TITLE', caption: 'Title', label: 'Title', required: true, length: 120, value: objBoard.title, container: false },
			{ id: 'field-board-about', type: 'multilinetextbox', name: 'ABOUT', caption: 'About', label: 'What the board is for', lines: 3, length: 400, value: objBoard.about, container: false }
		] }] }];
	}

	function render()
	{
		var strHTML = '';
		strHTML += '<div class="gs-formroot ge-fbdcontent">';
		strHTML += '<div class="gs-formbar ge-formbar"><button type="button" class="btn btn-primary ge-rfclose ge-fbdclose">Close</button><button type="button" class="btn btn-primary ge-rfsave ge-fbdsave" disabled="disabled">Save</button><div class="gs-formstatus ge-formstatus"></div></div>';
		strHTML += '<div class="gs-formfill"><div class="gs-formpanel ge-fbdform"></div></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objFormRenderer = new window.formRenderer(api, m_strFormID, { layoutSections: layout(), readonly: false, target: 'ge-fbdform', onChange: m_objThis.Form_onChange });
		m_objFormRenderer.render();
		api.element('#' + m_strFormID, '.ge-fbdclose').on('click', m_objThis.CloseButton_onClick);
		api.element('#' + m_strFormID, '.ge-fbdsave').on('click', m_objThis.SaveButton_onClick);
		api.fitToContent(m_strFormID, '.ge-fbdcontent');
	}

	// ============================================================
	// PUBLIC
	// ============================================================

	this.CloseButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		api.closeForm(m_strFormID);
	};

	this.Form_allowMultipleInstances = function()
	{
		return true;
	};

	this.Form_canClose = function()
	{
		return true;
	};

	this.Form_isDirty = function()
	{
		return (m_objFormRenderer !== null) && m_objFormRenderer.isDirty();
	};

	this.Form_onBeforeClose = function()
	{
		m_blnClosed = true;
	};

	this.Form_onBroadcast = function(strQueue_a, strMessage_a, objMessageData_a)
	{
	};

	this.Form_onChange = function(blnDirty_a)
	{
		api.element('#' + m_strFormID, '.ge-fbdsave').prop('disabled', !blnDirty_a);
	};

	this.Form_onClick = function()
	{
	};

	this.Form_onDblClick = function(objThis_a, objElement_a, objEvent_a)
	{
	};

	this.Form_onFocus = function(objParameters_a)
	{
	};

	this.Form_onLoad = function()
	{
		api.loadScripts(m_strFormID, [{ name: 'forumInit', url: 'space:forumcommon.js' }], function()
		{
			forumInit(api, function(strError_a)
			{
				if (m_blnClosed)
				{
					doNothing();
				}
				else if (strError_a.length > 0)
				{
					api.element('#' + m_strFormID, '.ge-formbody').html('<div class="gs-formmessage">' + api.escapeHTML(strError_a) + '</div>');
				}
				else
				{
					render();
				}
			});
		});
	};

	this.Form_onResize = function(intWidth_a, intHeight_a)
	{
	};

	this.FormTitle_onClick = function()
	{
	};

	// the list with this board in it (added, or replaced in its place), handed back for the keeper window to write
	this.SaveButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		var objData = m_objFormRenderer.getData();
		var strCode = String(objData.BOARD__CODE || '').toLowerCase().replace(/[^a-z0-9\-]/g, '');
		var objBoard = { code: strCode, title: String(objData.BOARD__TITLE || '').trim(), about: String(objData.BOARD__ABOUT || '').trim() };
		var arrResult = [];
		var blnPlaced = false;
		var intI = 0;

		if ((strCode.length === 0) || (objBoard.title.length === 0))
		{
			api.dialogAlert('A code and a title, please.');
		}
		else
		{
			for (intI = 0; intI < m_arrBoards.length; intI++)
			{
				if (m_arrBoards[intI].code === strCode)
				{
					arrResult.push(objBoard);
					blnPlaced = true;
				}
				else
				{
					arrResult.push({ code: m_arrBoards[intI].code, title: m_arrBoards[intI].title, about: m_arrBoards[intI].about });
				}
			}
			if (!blnPlaced)
			{
				arrResult.push(objBoard);
			}
			if (api.isFunction(m_objParameters.cbOnSaved))
			{
				m_objParameters.cbOnSaved(arrResult);
			}
			api.closeForm(m_strFormID);
		}
	};
}
