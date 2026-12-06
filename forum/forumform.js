// ForumForm - the Forum tile: the boards, a lister form (one lister field filling the window, the lister's toolbar its
// actions): Open (a board's threads in a window of its own, ForumThreadsForm; a double tap too), Search (words asked
// for, the hits in a ForumThreadsForm), and for a keeper Add / Edit / Remove boards (ForumBoardForm). Everything the
// forum knows comes from app forum (forumcommon.js forumCall); the window only draws. The server pages, searches and
// orders: the list holds one page. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_blnClosed = false;
	var m_arrBoards = [];			// the page the list shows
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

	// every board (a keeper's add, edit or remove writes the whole list back), then cb_a(arrBoards)
	function allBoards(cb_a)
	{
		forumCall(api, 'boards', '', '', { all: true }, function(objData_a, strError_a)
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
				cb_a(objData_a.items);
			}
		});
	}

	function build()
	{
		var strHTML = '';
		strHTML += '<div class="gs-formroot ge-fbcontent">';
		strHTML += '<div class="gs-formstatus ge-formstatus ge-fbstatus"></div>';
		strHTML += '<div class="gs-formlist ge-fblist"></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objContent.limit = parseInt(g_objForumSettings.pagesize, 10) || 25;
		load('');
	}

	// a page of the boards (objContent_a: forumListContent's), kept, then cb_a(objData)
	function fetch(objContent_a, cb_a)
	{
		forumCall(api, 'boards', '', '', objContent_a, function(objData_a, strError_a)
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
				m_arrBoards = objData_a.items;
				m_objContent = { offset: objData_a.offset, limit: objData_a.limit, search: String(objContent_a.search || ''), order: objContent_a.order || [] };
				cb_a(objData_a);
			}
		});
	}

	function fields()
	{
		return [
			{ code: 'CODE', caption: 'Code', visible: false },
			// (the lister takes a width per column; the one without takes what is left: what a board is about has the room)
			{ code: 'TITLE', caption: 'Board', type: 'STRING', visible: true, sortable: true, width: '22%' },
			{ code: 'ABOUT', caption: 'About', type: 'STRING', visible: true, sortable: false },
			{ code: 'THREADS', caption: 'Threads', type: 'STRING', visible: true, sortable: true, width: '11%' },
			{ code: 'UPDATED', caption: 'Last activity', type: 'STRING', visible: true, sortable: true, width: '19%' }
		];
	}

	// the page the list shows read again from the server, then the list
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
			setStatus(strStatus_a || ((objData_a.total === 0) ? 'No boards yet' : ''));
		});
	}

	function operation(strOperation_a)
	{
		var objBoard = selected();
		var arrKept = [];
		var intI = 0;

		if (strOperation_a === 'BOARD-OPEN')
		{
			if (objBoard !== null)
			{
				api.openApplicationForm(m_objThis, 'ForumThreadsForm', objBoard.title.toUpperCase(), { board: objBoard.code, boardtitle: objBoard.title });
			}
		}
		else if (strOperation_a === 'BOARD-SEARCH')
		{
			api.dialogPrompt('Words to look for in titles and posts', '', function(strWords_a)
			{
				var strWords = String(strWords_a || '').trim();
				if (strWords_a === null)
				{
					doNothing();
				}
				else if (strWords.length < 2)
				{
					api.dialogAlert('A word or two to look for, please.');
				}
				else
				{
					api.openApplicationForm(m_objThis, 'ForumThreadsForm', 'SEARCH - ' + strWords.toUpperCase(), { search: strWords });
				}
			});
		}
		else if (strOperation_a === 'BOARD-ADD')
		{
			allBoards(function(arrAll_a)
			{
				api.openApplicationForm(m_objThis, 'ForumBoardForm', 'ADD BOARD', { boards: arrAll_a, cbOnSaved: function(arrBoards_a)
				{
					if (!m_blnClosed)
					{
						saveBoards(arrBoards_a, 'Board added');
					}
				} });
			});
		}
		else if (((strOperation_a === 'BOARD-EDIT') || (strOperation_a === 'BOARD-REMOVE')) && (objBoard !== null) && (objBoard.code === 'system'))
		{
			api.dialogAlert('The System board is the forum\'s own: it cannot be edited or removed.');
		}
		else if ((strOperation_a === 'BOARD-EDIT') && (objBoard !== null))
		{
			allBoards(function(arrAll_a)
			{
				api.openApplicationForm(m_objThis, 'ForumBoardForm', 'EDIT BOARD - ' + objBoard.title.toUpperCase(), { boards: arrAll_a, code: objBoard.code, cbOnSaved: function(arrBoards_a)
				{
					if (!m_blnClosed)
					{
						saveBoards(arrBoards_a, 'Board saved');
					}
				} });
			});
		}
		else if ((strOperation_a === 'BOARD-REMOVE') && (objBoard !== null))
		{
			api.dialogConfirm('Take ' + objBoard.title + ' off the list? Its threads stay on disk, unlisted.', function(blnYes_a)
			{
				if (blnYes_a)
				{
					allBoards(function(arrAll_a)
					{
						for (intI = 0; intI < arrAll_a.length; intI++)
						{
							if (arrAll_a[intI].code !== objBoard.code)
							{
								arrKept.push({ code: arrAll_a[intI].code, title: arrAll_a[intI].title, about: arrAll_a[intI].about });
							}
						}
						saveBoards(arrKept, 'Board removed');
					});
				}
			});
		}
	}

	// a keeper sets the boards; everyone opens and searches (Add first, as every lister)
	function operations()
	{
		var arrResult = [];
		if (g_objForumSettings.keeper)
		{
			arrResult.push({ code: 'BOARD-ADD', caption: 'Add', requiresselection: false });
		}
		arrResult.push({ code: 'BOARD-OPEN', caption: 'Open', requiresselection: true });
		arrResult.push({ code: 'BOARD-SEARCH', caption: 'Search', requiresselection: false });
		if (g_objForumSettings.keeper)
		{
			arrResult.push({ code: 'BOARD-EDIT', caption: 'Edit', requiresselection: true });
			arrResult.push({ code: 'BOARD-REMOVE', caption: 'Remove', requiresselection: true });
		}
		return arrResult;
	}

	function rows()
	{
		var arrResult = [];
		var intI = 0;
		for (intI = 0; intI < m_arrBoards.length; intI++)
		{
			arrResult.push([m_arrBoards[intI].code, m_arrBoards[intI].title, m_arrBoards[intI].about, String(m_arrBoards[intI].threads), m_arrBoards[intI].updated ? forumWhen(m_arrBoards[intI].updated) : '']);
		}
		return arrResult;
	}

	// the boards written back after an add, edit or remove (the server takes the whole list from a keeper)
	function saveBoards(arrBoards_a, strStatus_a)
	{
		forumCall(api, 'boardsave', '', '', { boards: arrBoards_a }, function(objData_a, strError_a)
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
				forumNotify({ type: 'board', from: m_strFormID });
				load(strStatus_a);
			}
		});
	}

	function selected()
	{
		var objResult = null;
		var intI = 0;
		for (intI = 0; intI < m_arrBoards.length; intI++)
		{
			if (m_arrBoards[intI].code === m_strSelected)
			{
				objResult = m_arrBoards[intI];
			}
		}
		if ((objResult === null) && (m_objPicked !== null) && (m_objPicked.code === m_strSelected))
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
		m_objForm = api.listForm(m_strFormID, 'ge-fblist', {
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
					operation('BOARD-OPEN');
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
					// a thread started or removed elsewhere changes the counts; boards changed by another keeper window too
					m_fnWatcher = function(objEvent_a)
					{
						if (!m_blnClosed && ((objEvent_a.type === 'thread') || (objEvent_a.type === 'board')) && (objEvent_a.from !== m_strFormID))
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
	this.getBoards = function()
	{
		return m_arrBoards;
	};
}
