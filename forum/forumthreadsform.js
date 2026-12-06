// ForumThreadsForm - a board's threads (pinned first, then by latest activity) or the hits of a search, a lister form:
// Add (a new thread, ForumPostForm), Open (the thread in its own window, ForumThreadForm; a double tap too), Remove
// (the author's own or any for a keeper), and for a keeper Lock / Unlock and Pin / Unpin. Parameters: { board, boardtitle }
// or { search: words }. The server pages, searches and orders: the list holds one page. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumThreadsForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_strBoard = String(m_objParameters.board || '');
	var m_strSearch = String(m_objParameters.search || '');
	var m_blnClosed = false;
	var m_arrThreads = [];			// the page the list shows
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
		strHTML += '<div class="gs-formroot ge-ftcontent">';
		strHTML += '<div class="gs-formstatus ge-formstatus ge-ftstatus"></div>';
		strHTML += '<div class="gs-formlist ge-ftlist"></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objContent.limit = parseInt(g_objForumSettings.pagesize, 10) || 25;
		load('');
	}

	// a page of the board's threads or of the search's hits (objContent_a: forumListContent's), kept, then cb_a(objData)
	function fetch(objContent_a, cb_a)
	{
		var fnDone = function(objData_a, strError_a)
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
				m_arrThreads = objData_a.items;
				m_objContent = { offset: objData_a.offset, limit: objData_a.limit, search: String(objContent_a.search || ''), order: objContent_a.order || [] };
				cb_a(objData_a);
			}
		};

		if (m_strSearch.length > 0)
		{
			forumCall(api, 'search', '', '', { words: m_strSearch, offset: objContent_a.offset, limit: objContent_a.limit, search: objContent_a.search, order: objContent_a.order }, fnDone);
		}
		else
		{
			forumCall(api, 'threads', m_strBoard, '', objContent_a, fnDone);
		}
	}

	function fields()
	{
		var arrResult = [
			{ code: 'CODE', caption: 'Code', visible: false },
			// the thread's title is what is read: it has the room. Who started it is not shown (4 Dec)
			{ code: 'TITLE', caption: 'Thread', type: 'STRING', visible: true, sortable: true, width: '50%' },
			{ code: 'POSTS', caption: 'Posts', type: 'STRING', visible: true, sortable: true, width: '10%' },
			{ code: 'LASTBY', caption: 'Last by', type: 'STRING', visible: true, sortable: true, width: '18%' },
			{ code: 'UPDATED', caption: 'Last activity', type: 'STRING', visible: true, sortable: true }
		];
		if (m_strSearch.length > 0)
		{
			arrResult = [
				{ code: 'CODE', caption: 'Code', visible: false },
				{ code: 'TITLE', caption: 'Thread', type: 'STRING', visible: true, sortable: true, width: '22%' },
				{ code: 'NUMBER', caption: 'Post', type: 'STRING', visible: true, sortable: true, width: '8%' },
				{ code: 'AUTHOR', caption: 'By', type: 'STRING', visible: true, sortable: true, width: '14%' },
				{ code: 'SNIPPET', caption: 'Text', type: 'STRING', visible: true, sortable: false },
				{ code: 'CREATED', caption: 'When', type: 'STRING', visible: true, sortable: true, width: '16%' }
			];
		}
		return arrResult;
	}

	function flags(objThread_a)
	{
		return (objThread_a.pinned ? '\uD83D\uDCCC ' : '') + (objThread_a.locked ? '\uD83D\uDD12 ' : '');
	}

	// the page the list shows read again from the server (the board's threads or the search's hits), then the list
	function load(strStatus_a)
	{
		fetch(m_objContent, function(objData_a)
		{
			if (m_objList && api.isFunction(m_objList.setData))
			{
				m_objList.setData(forumListResponse(objData_a, fields(), rows(), operations()));
			}
			else
			{
				showList(objData_a);
			}
			setStatus(strStatus_a || ((objData_a.total === 0) ? ((m_strSearch.length > 0) ? 'Nothing holds those words' : 'No threads yet - press Add') : ''));
		});
	}

	function operation(strOperation_a)
	{
		var objItem = selected();

		if (strOperation_a === 'THREAD-ADD')
		{
			if (m_strSearch.length > 0)
			{
				api.dialogAlert('Open a board to start a thread there.');
			}
			else
			{
				api.openApplicationForm(m_objThis, 'ForumPostForm', 'NEW THREAD - ' + String(m_objParameters.boardtitle || m_strBoard).toUpperCase(), { mode: 'newthread', board: m_strBoard,
					cbOnSaved: function(objThread_a)
					{
						if (!m_blnClosed)
						{
							forumNotify({ type: 'thread', from: m_strFormID });
							load('Thread started');
							api.openApplicationForm(m_objThis, 'ForumThreadForm', objThread_a.title.toUpperCase(), { thread: objThread_a.guid });
						}
					} });
			}
		}
		else if ((strOperation_a === 'THREAD-OPEN') && (objItem !== null))
		{
			api.openApplicationForm(m_objThis, 'ForumThreadForm', String(objItem.title).toUpperCase(), { thread: threadGuid(objItem), post: (m_strSearch.length > 0) ? objItem.post : '', first: (objItem.board === 'system') });
		}
		else if ((strOperation_a === 'THREAD-REMOVE') && (objItem !== null))
		{
			api.dialogConfirm('Remove "' + objItem.title + '" and every post in it?', function(blnYes_a)
			{
				if (blnYes_a)
				{
					forumCall(api, 'deletethread', '', '', { thread: threadGuid(objItem) }, function(objData_a, strError_a, objReply_a)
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
							forumNotify({ type: 'thread', from: m_strFormID });
							load(objReply_a.message);
						}
					});
				}
			});
		}
		else if (((strOperation_a === 'THREAD-LOCK') || (strOperation_a === 'THREAD-PIN')) && (objItem !== null))
		{
			forumCall(api, (strOperation_a === 'THREAD-LOCK') ? 'lock' : 'pin', '', '', { thread: threadGuid(objItem), on: !objItem[(strOperation_a === 'THREAD-LOCK') ? 'locked' : 'pinned'] }, function(objData_a, strError_a, objReply_a)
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
					forumNotify({ type: 'thread', from: m_strFormID });
					load(objReply_a.message);
				}
			});
		}
	}

	// Add first; the row operations dimmed until a row is picked; a keeper's ones only for a keeper (no permission otherwise)
	function operations()
	{
		var arrResult = [
			{ code: 'THREAD-ADD', caption: 'Add', requiresselection: false },
			{ code: 'THREAD-OPEN', caption: 'Open', requiresselection: true },
			{ code: 'THREAD-REMOVE', caption: 'Remove', requiresselection: true }
		];
		if (g_objForumSettings.keeper)
		{
			arrResult.push({ code: 'THREAD-LOCK', caption: 'Lock / Unlock', requiresselection: true });
			arrResult.push({ code: 'THREAD-PIN', caption: 'Pin / Unpin', requiresselection: true });
		}
		return arrResult;
	}

	function rows()
	{
		var arrResult = [];
		var intI = 0;
		var objItem = null;
		for (intI = 0; intI < m_arrThreads.length; intI++)
		{
			objItem = m_arrThreads[intI];
			if (m_strSearch.length > 0)
			{
				arrResult.push([objItem.post, objItem.title, '#' + objItem.number, objItem.authorname, objItem.snippet, forumWhen(objItem.created)]);
			}
			else
			{
				arrResult.push([objItem.guid, flags(objItem) + objItem.title, String(objItem.posts), objItem.lastby, forumWhen(objItem.updated)]);
			}
		}
		return arrResult;
	}

	function selected()
	{
		var objResult = null;
		var intI = 0;
		for (intI = 0; intI < m_arrThreads.length; intI++)
		{
			if (((m_strSearch.length > 0) ? m_arrThreads[intI].post : m_arrThreads[intI].guid) === m_strSelected)
			{
				objResult = m_arrThreads[intI];
			}
		}
		if ((objResult === null) && (m_objPicked !== null) && (((m_strSearch.length > 0) ? m_objPicked.post : m_objPicked.guid) === m_strSelected))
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
		m_objForm = api.listForm(m_strFormID, 'ge-ftlist', {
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
					operation('THREAD-OPEN');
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

	function threadGuid(objItem_a)
	{
		return (m_strSearch.length > 0) ? objItem_a.thread : objItem_a.guid;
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
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.65, 960)), height: Math.round(Math.min((window.innerHeight || 768) * 0.65, 640)) };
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
					// a post or thread made or removed in another window: the counts and the order change
					m_fnWatcher = function(objEvent_a)
					{
						if (!m_blnClosed && ((objEvent_a.type === 'post') || (objEvent_a.type === 'thread')) && (objEvent_a.from !== m_strFormID))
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
	this.getThreads = function()
	{
		return m_arrThreads;
	};
}
