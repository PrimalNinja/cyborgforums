// ForumMessagesForm - a member's messages, a lister form: Add (a new message, ForumPostForm), Open (the message read in
// its own window, ForumMessageForm; a double tap too), Remove (this member's copy), Report, and Sent / Inbox to switch
// folders (a toggle, no selection needed). Unread messages are marked. Opened with { to: <login name> } it opens a
// new message to that member at once. The server pages, searches and orders: the list holds one page. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumMessagesForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_blnClosed = false;
	var m_strFolder = 'in';
	var m_arrMessages = [];			// the page the list shows
	var m_strSelected = '';
	var m_objPicked = null;			// the row picked, also when the list has gone to another page
	var m_objContent = { offset: 0, limit: 25, search: '', order: [] };	// the page the list shows, as last asked for
	var m_objForm = null;
	var m_objList = null;
	var m_objLastTap = { id: '', time: 0 };
	var m_fnWatcher = null;

	// ============================================================
	// PRIVATE
	// ============================================================

	function build()
	{
		var strHTML = '';
		strHTML += '<div class="gs-formroot ge-fmcontent">';
		strHTML += '<div class="gs-formstatus ge-formstatus ge-fmstatus"></div>';
		strHTML += '<div class="gs-formlist ge-fmlist"></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objContent.limit = parseInt(g_objForumSettings.pagesize, 10) || 25;
		load('');
		if (String(m_objParameters.to || '').length > 0)
		{
			compose(String(m_objParameters.to), '', '');
		}
	}

	function compose(strTo_a, strSubject_a, strText_a)
	{
		api.openApplicationForm(m_objThis, 'ForumPostForm', 'NEW MESSAGE', { mode: 'message', to: strTo_a, subject: strSubject_a, text: strText_a,
			cbOnSaved: function()
			{
				if (!m_blnClosed)
				{
					forumNotify({ type: 'message', from: m_strFormID });
					switchFolder('out', 'Message sent');
				}
			} });
	}

	// a page of the folder's messages (objContent_a: forumListContent's), kept, then cb_a(objData)
	function fetch(objContent_a, cb_a)
	{
		forumCall(api, 'messages', m_strFolder, '', objContent_a, function(objData_a, strError_a)
		{
			if (m_blnClosed)
			{
				doNothing();
			}
			else if (strError_a.length > 0)
			{
				api.dialogAlert(strError_a);
			}
			else
			{
				m_arrMessages = objData_a.items;
				m_objContent = { offset: objData_a.offset, limit: objData_a.limit, search: String(objContent_a.search || ''), order: objContent_a.order || [] };
				if (m_strFolder === 'in')
				{
					g_objForumSettings.unread = objData_a.unread;
				}
				cb_a(objData_a);
			}
		});
	}

	function fields()
	{
		return [
			{ code: 'CODE', caption: 'Code', visible: false },
			{ code: 'READ', caption: '', type: 'STRING', visible: true, sortable: true, width: '5%' },
			{ code: 'SUBJECT', caption: 'Subject', type: 'STRING', visible: true, sortable: true },
			{ code: 'WHO', caption: (m_strFolder === 'in') ? 'From' : 'To', type: 'STRING', visible: true, sortable: true, width: '20%' },
			{ code: 'WHEN', caption: 'When', type: 'STRING', visible: true, sortable: true, width: '18%' },
			{ code: 'FILES', caption: 'Files', type: 'STRING', visible: true, sortable: true, width: '9%' }
		];
	}

	// the page the list shows read again from the server, then the list
	function load(strStatus_a)
	{
		fetch(m_objContent, function(objData_a)
		{
			// the folder's columns and buttons differ: the list is drawn afresh on a switch, given the page otherwise
			if (m_objList && api.isFunction(m_objList.setData))
			{
				m_objList.setData(forumListResponse(objData_a, fields(), rows(), operations()));
			}
			else
			{
				showList(objData_a);
			}
			setStatus(strStatus_a || ((objData_a.total === 0) ? ((m_strFolder === 'in') ? 'Nothing here yet' : 'Nothing sent yet') : ((m_strFolder === 'in') && (objData_a.unread > 0) ? objData_a.unread + ' unread' : '')));
		});
	}

	function operation(strOperation_a)
	{
		var objMessage = selected();

		if (strOperation_a === 'MSG-ADD')
		{
			compose('', '', '');
		}
		else if ((strOperation_a === 'MSG-OPEN') && (objMessage !== null))
		{
			api.openApplicationForm(m_objThis, 'ForumMessageForm', String(objMessage.subject).toUpperCase(), { guid: objMessage.guid, folder: m_strFolder,
				cbOnChanged: function()
				{
					if (!m_blnClosed)
					{
						load('');
					}
				} });
		}
		else if ((strOperation_a === 'MSG-REMOVE') && (objMessage !== null))
		{
			api.dialogConfirm('Remove "' + objMessage.subject + '" from your ' + ((m_strFolder === 'in') ? 'inbox' : 'sent messages') + '?', function(blnYes_a)
			{
				if (blnYes_a)
				{
					forumCall(api, 'deletemessage', '', '', { guid: objMessage.guid }, function(objData_a, strError_a, objReply_a)
					{
						if (m_blnClosed)
						{
							doNothing();
						}
						else if (strError_a.length > 0)
						{
							api.dialogAlert(strError_a);
						}
						else
						{
							load(objReply_a.message);
						}
					});
				}
			});
		}
		else if ((strOperation_a === 'MSG-REPORT') && (objMessage !== null))
		{
			api.dialogPrompt('Why should the keepers look at this message?', '', function(strReason_a)
			{
				if (strReason_a !== null)
				{
					forumCall(api, 'report', '', '', { message: objMessage.guid, reason: String(strReason_a || '') }, function(objData_a, strError_a, objReply_a)
					{
						if (m_blnClosed)
						{
							doNothing();
						}
						else if (strError_a.length > 0)
						{
							api.dialogAlert(strError_a);
						}
						else
						{
							setStatus(objReply_a.message);
						}
					});
				}
			});
		}
		else if (strOperation_a === 'MSG-FOLDER')
		{
			switchFolder((m_strFolder === 'in') ? 'out' : 'in', '');
		}
	}

	function operations()
	{
		return [
			{ code: 'MSG-ADD', caption: 'Add', requiresselection: false },
			{ code: 'MSG-OPEN', caption: 'Open', requiresselection: true },
			{ code: 'MSG-REMOVE', caption: 'Remove', requiresselection: true },
			{ code: 'MSG-REPORT', caption: 'Report', requiresselection: true },
			{ code: 'MSG-FOLDER', caption: (m_strFolder === 'in') ? 'Sent' : 'Inbox', requiresselection: false }
		];
	}

	function rows()
	{
		var arrResult = [];
		var intI = 0;
		var objMessage = null;
		for (intI = 0; intI < m_arrMessages.length; intI++)
		{
			objMessage = m_arrMessages[intI];
			arrResult.push([objMessage.guid, objMessage.read ? '' : '●', objMessage.subject, (m_strFolder === 'in') ? objMessage.fromname : objMessage.toname, forumWhen(objMessage.created), (objMessage.attachments && objMessage.attachments.length > 0) ? String(objMessage.attachments.length) : '']);
		}
		return arrResult;
	}

	function selected()
	{
		var objResult = null;
		var intI = 0;
		for (intI = 0; intI < m_arrMessages.length; intI++)
		{
			if (m_arrMessages[intI].guid === m_strSelected)
			{
				objResult = m_arrMessages[intI];
			}
		}
		if ((objResult === null) && (m_objPicked !== null) && (m_objPicked.guid === m_strSelected))
		{
			objResult = m_objPicked;
		}
		return objResult;
	}

	function setStatus(strText_a)
	{
		api.setStatus(m_strFormID, strText_a);
	}

	function showList(objData_a)
	{
		m_strSelected = '';
		m_objForm = api.listForm(m_strFormID, 'ge-fmlist', {
			listtype: 'LIST',
			flow: 'PAGED',
			allowsearch: true,
			initialData: forumListResponse(objData_a, fields(), rows(), operations()),
			cbLoadData: function(objRequest_a, cb_a)
			{
				fetch(forumListContent(objRequest_a, m_objContent.limit), function(objPage_a)
				{
					cb_a(forumListResponse(objPage_a, fields(), rows(), operations()));
				});
			},
			cbOnClick: function(arrRow_a, strID_a)
			{
				var intNow = new Date().getTime();
				m_strSelected = arrRow_a[0];
				m_objPicked = selected();
				if ((m_objLastTap.id === m_strSelected) && (intNow - m_objLastTap.time < 400))
				{
					m_objLastTap = { id: '', time: 0 };
					operation('MSG-OPEN');
				}
				else
				{
					m_objLastTap = { id: m_strSelected, time: intNow };
				}
			},
			cbOnOperation: function(strOperation_a, arrRow_a, strID_a)
			{
				if (arrRow_a)
				{
					m_strSelected = arrRow_a[0];
					m_objPicked = selected();
				}
				operation(strOperation_a);
			}
		});
		m_objList = m_objForm.getLister('LIST', 'ITEMS');
	}

	function switchFolder(strFolder_a, strStatus_a)
	{
		m_strFolder = strFolder_a;
		m_objList = null;
		m_objPicked = null;
		m_objContent = { offset: 0, limit: m_objContent.limit, search: '', order: [] };
		load(strStatus_a);
	}

	// ============================================================
	// PUBLIC
	// ============================================================

	this.Form_allowMultipleInstances = function()
	{
		return true;
	};

	this.Form_canClose = function()
	{
		return true;
	};

	this.Form_getWindowSize = function()
	{
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.6, 900)), height: Math.round(Math.min((window.innerHeight || 768) * 0.6, 600)) };
	};

	this.Form_isDirty = function()
	{
		return false;
	};

	this.Form_onBeforeClose = function()
	{
		m_blnClosed = true;
		if (m_fnWatcher !== null)
		{
			forumUnwatch(m_fnWatcher);
			m_fnWatcher = null;
		}
	};

	this.Form_onBroadcast = function(strQueue_a, strMessage_a, objMessageData_a)
	{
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
					build();
					m_fnWatcher = function(objEvent_a)
					{
						if (!m_blnClosed && (objEvent_a.type === 'message') && (objEvent_a.from !== m_strFormID))
						{
							load('');
						}
					};
					forumWatch(m_fnWatcher);
				}
			});
		});
	};

	this.Form_onResize = function(intWidth_a, intHeight_a)
	{
		if (m_objForm && api.isFunction(m_objForm.resize))
		{
			m_objForm.resize();
		}
	};

	this.FormTitle_onClick = function()
	{
	};

	// for tests
	this.getMessages = function()
	{
		return m_arrMessages;
	};
}
