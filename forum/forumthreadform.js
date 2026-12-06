// ForumThreadForm - one thread, as every other lister: its posts are a list (#, who, when, the start of the post) with
// the lister's own search over the whole thread and its pages. A post is read in a window of its own (ForumReadForm):
// Open, or a double tap on its row - one window per post, so several can be side by side. The lister's toolbar carries
// what may be done: Close, Open, Reply, then for the post picked Quote, Edit, Remove, Report (dimmed until a post is
// picked, and when they are not this member's to use), then the thread's Lock / Unlock, Pin / Unpin and Remove thread
// (dimmed unless a keeper; Remove thread also for its author). What does not fit across goes under More
// (api.toolbarFit). Parameters: { thread, post (a post to open on: its row picked and its window opened), first (pick
// the first post: the System board's threads) }. The server pages: the list holds one page of the posts, each with
// its start as plain words; a post's text is fetched when it is read, quoted or edited. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumThreadForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_strThread = String(m_objParameters.thread || '');
	var m_blnClosed = false;
	var m_objThread = null;
	var m_arrPosts = [];			// the page of posts the list shows (no texts: excerpt, the start of each)
	var m_strSelected = '';			// the guid of the post picked
	var m_objPicked = null;			// the post picked, also when the list has gone to another page
	var m_objContent = { offset: 0, limit: 25, search: '', order: [] };	// the page the list shows, as last asked for
	var m_strPick = '';				// a post the list's next page is to be the one of (the list measuring its room)
	var m_objForm = null;			// the lister as a form (api.listForm)
	var m_objList = null;
	var m_fnWatcher = null;
	var m_blnOpenedAsked = false;	// the post the window was opened for has had its own window opened

	// ============================================================
	// PRIVATE
	// ============================================================

	function build()
	{
		var strHTML = '';

		strHTML += '<div class="gs-formroot ge-fhcontent">';
		strHTML += '<div class="gs-formstatus ge-formstatus ge-fhstatus"></div>';
		strHTML += '<div class="gs-formlist ge-fhlist"></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objContent.limit = parseInt(g_objForumSettings.pagesize, 10) || 25;
		// a thread opens on its newest post; one from a search on the post found; the System board's on the first
		load(String(m_objParameters.post || ''));
	}

	function enabledFor(objPost_a, strKind_a)
	{
		var blnKeeper = g_objForumSettings.keeper;
		var blnLocked = (m_objThread !== null) && m_objThread.locked && !blnKeeper;
		var blnResult = false;

		if ((objPost_a === null) || objPost_a.deleted)
		{
			blnResult = false;
		}
		else if (strKind_a === 'QUOTE')
		{
			blnResult = !blnLocked;
		}
		else if (strKind_a === 'EDIT')
		{
			blnResult = objPost_a.mine && !blnLocked;
		}
		else if (strKind_a === 'REMOVE')
		{
			blnResult = (objPost_a.mine || blnKeeper) && (objPost_a.number > 1);
		}
		else if (strKind_a === 'REPORT')
		{
			blnResult = !objPost_a.mine;
		}

		return blnResult;
	}

	// the post picked when the one asked for is not there: the System board's threads their first, any other its newest
	function fallback()
	{
		return (m_objParameters.first === true) ? 'first' : 'last';
	}

	// a page of the thread's posts (objContent_a: forumListContent's, with pick / fallback when a post's page is
	// wanted); what it holds is kept, and the post it picked, then cb_a(objData)
	function fetch(objContent_a, cb_a)
	{
		forumCall(api, 'thread', m_strThread, '', objContent_a, function(objData_a, strError_a)
		{
			if (m_blnClosed)
			{
				doNothing();
			}
			else if (strError_a.length > 0)
			{
				setStatus(strError_a);
			}
			else
			{
				m_objThread = objData_a.thread;
				m_arrPosts = objData_a.items;
				m_objContent = { offset: objData_a.offset, limit: objData_a.limit, search: String(objContent_a.search || ''), order: objContent_a.order || [] };
				if (objData_a.pick !== null)
				{
					m_objPicked = objData_a.pick;
					m_strSelected = String(objData_a.pick.guid);
				}
				cb_a(objData_a);
			}
		});
	}

	function fields()
	{
		return [
			{ code: 'CODE', caption: 'Code', visible: false },
			{ code: 'NUMBER', caption: '#', type: 'STRING', visible: true, sortable: false, width: '8%' },
			{ code: 'AUTHOR', caption: 'By', type: 'STRING', visible: true, sortable: true, width: '18%' },
			{ code: 'CREATED', caption: 'When', type: 'STRING', visible: true, sortable: false, width: '20%' },
			{ code: 'TEXT', caption: 'Post', type: 'STRING', visible: true, sortable: false }
		];
	}

	// the page of the post to pick (strPost_a; '' the one picked, or the newest - with first: true the first) read
	// again from the server, and the list drawn with it
	function load(strPost_a)
	{
		m_strPick = (String(strPost_a || '').length > 0) ? String(strPost_a) : ((m_strSelected.length > 0) ? m_strSelected : fallback());
		fetch({ offset: m_objContent.offset, limit: m_objContent.limit, search: m_objContent.search, order: m_objContent.order, pick: m_strPick, fallback: fallback() }, function(objData_a)
		{
			show(objData_a);
			if ((String(strPost_a || '').length > 0) && (String(m_objParameters.post || '') === String(strPost_a)) && !m_blnOpenedAsked)
			{
				// opened from a search on a post: that post's own window comes up with the list
				m_blnOpenedAsked = true;
				read(selected());
			}
		});
	}

	function operation(strOperation_a)
	{
		var objPost = selected();

		if (strOperation_a === 'THREAD-CLOSE')
		{
			api.closeForm(m_strFormID);
		}
		else if ((strOperation_a === 'POST-OPEN') && (objPost !== null))
		{
			read(objPost);
		}
		else if (strOperation_a === 'POST-REPLY')
		{
			reply('');
		}
		else if ((strOperation_a === 'POST-QUOTE') && enabledFor(objPost, 'QUOTE'))
		{
			whole(objPost, function(objWhole_a)
			{
				reply("'''" + objWhole_a.authorname + " wrote:'''\n<code>" + String(objWhole_a.text).replace(/<\/?code>/gi, '') + '</code>\n\n');
			});
		}
		else if ((strOperation_a === 'POST-EDIT') && enabledFor(objPost, 'EDIT'))
		{
			whole(objPost, function(objWhole_a)
			{
				api.openApplicationForm(m_objThis, 'ForumPostForm', 'EDIT POST #' + objWhole_a.number, { mode: 'edit', post: objWhole_a, cbOnSaved: function()
				{
					if (!m_blnClosed)
					{
						forumNotify({ type: 'post', from: m_strFormID });
						load(objWhole_a.guid);
					}
				} });
			});
		}
		else if ((strOperation_a === 'POST-REMOVE') && enabledFor(objPost, 'REMOVE'))
		{
			removePost(objPost);
		}
		else if ((strOperation_a === 'POST-REPORT') && enabledFor(objPost, 'REPORT'))
		{
			report(objPost);
		}
		else if (strOperation_a === 'THREAD-LOCK')
		{
			threadSet('lock', !m_objThread.locked);
		}
		else if (strOperation_a === 'THREAD-PIN')
		{
			threadSet('pin', !m_objThread.pinned);
		}
		else if (strOperation_a === 'THREAD-REMOVE')
		{
			removeThread();
		}
	}

	function operations()
	{
		return [
			{ code: 'THREAD-CLOSE', caption: 'Close', requiresselection: false },
			{ code: 'POST-OPEN', caption: 'Open', requiresselection: true },
			{ code: 'POST-REPLY', caption: 'Reply', requiresselection: false },
			{ code: 'POST-QUOTE', caption: 'Quote', requiresselection: true },
			{ code: 'POST-EDIT', caption: 'Edit', requiresselection: true },
			{ code: 'POST-REMOVE', caption: 'Remove', requiresselection: true },
			{ code: 'POST-REPORT', caption: 'Report', requiresselection: true },
			{ code: 'THREAD-LOCK', caption: ((m_objThread !== null) && m_objThread.locked) ? 'Unlock' : 'Lock', requiresselection: false },
			{ code: 'THREAD-PIN', caption: ((m_objThread !== null) && m_objThread.pinned) ? 'Unpin' : 'Pin', requiresselection: false },
			{ code: 'THREAD-REMOVE', caption: 'Remove thread', requiresselection: false }
		];
	}

	// a post in a window of its own (fetched whole: the list holds only its start); what is done to it there is done
	// here (this window knows the thread)
	function read(objPost_a)
	{
		var blnKeeper = g_objForumSettings.keeper;

		if (objPost_a !== null)
		{
			whole(objPost_a, function(objWhole_a)
			{
				api.openApplicationForm(m_objThis, 'ForumReadForm', '#' + objWhole_a.number + ' - ' + String(m_objThread.title).toUpperCase(), {
					post: objWhole_a,
					rights: { reply: !(m_objThread.locked && !blnKeeper), quote: enabledFor(objWhole_a, 'QUOTE'), edit: enabledFor(objWhole_a, 'EDIT'), remove: enabledFor(objWhole_a, 'REMOVE'), report: enabledFor(objWhole_a, 'REPORT') },
					cbOnOperation: function(strOperation_a, objRead_a)
					{
						if (!m_blnClosed)
						{
							m_strSelected = String(objRead_a.guid);
							m_objPicked = objWhole_a;
							toolbarState();
							operation(strOperation_a);
						}
					}
				});
			});
		}
	}

	function removePost(objPost_a)
	{
		api.dialogConfirm('Remove post #' + objPost_a.number + '?', function(blnYes_a)
		{
			if (blnYes_a)
			{
				forumCall(api, 'deletepost', '', '', { post: objPost_a.guid }, function(objData_a, strError_a)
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
						forumNotify({ type: 'post', from: m_strFormID });
						load('');
					}
				});
			}
		});
	}

	function removeThread()
	{
		api.dialogConfirm('Remove this thread and every post in it?', function(blnYes_a)
		{
			if (blnYes_a)
			{
				forumCall(api, 'deletethread', '', '', { thread: m_strThread }, function(objData_a, strError_a)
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
						api.closeForm(m_strFormID);
					}
				});
			}
		});
	}

	function reply(strText_a)
	{
		api.openApplicationForm(m_objThis, 'ForumPostForm', 'REPLY - ' + m_objThread.title.toUpperCase(), { mode: 'reply', thread: m_strThread, text: strText_a,
			cbOnSaved: function()
			{
				if (!m_blnClosed)
				{
					forumNotify({ type: 'post', from: m_strFormID });
					m_strSelected = '';
					load('');
				}
			} });
	}

	function report(objPost_a)
	{
		api.dialogPrompt('Why should the keepers look at post #' + objPost_a.number + '?', '', function(strReason_a)
		{
			if (strReason_a !== null)
			{
				forumCall(api, 'report', '', '', { post: objPost_a.guid, reason: String(strReason_a || '') }, function(objData_a, strError_a, objReply_a)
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

	function rows()
	{
		var arrResult = [];
		var intI = 0;

		for (intI = 0; intI < m_arrPosts.length; intI++)
		{
			arrResult.push([m_arrPosts[intI].guid, '#' + m_arrPosts[intI].number, m_arrPosts[intI].authorname, forumWhen(m_arrPosts[intI].created) + (m_arrPosts[intI].edited ? ' (edited)' : ''), m_arrPosts[intI].excerpt]);
		}

		return arrResult;
	}

	function selected()
	{
		var objResult = null;
		var intI = 0;

		for (intI = 0; intI < m_arrPosts.length; intI++)
		{
			if (m_arrPosts[intI].guid === m_strSelected)
			{
				objResult = m_arrPosts[intI];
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

	// the thread drawn: its page of posts in the list (made once, given the page again after), the post picked lit,
	// the toolbar's state, the status line
	function show(objData_a)
	{
		if (m_objList === null)
		{
			m_objForm = api.listForm(m_strFormID, 'ge-fhlist', {
				listtype: 'LIST',
				flow: 'PAGED',
				allowsearch: true,
				initialData: forumListResponse(objData_a, fields(), rows(), operations()),
				cbLoadData: function(objRequest_a, cb_a)
				{
					var objContent = forumListContent(objRequest_a, m_objContent.limit);

					if (m_strPick.length > 0)
					{
						// (the list measuring its room asks again: the page of the post picked still)
						objContent.pick = m_strPick;
						objContent.fallback = fallback();
					}
					fetch(objContent, function(objPage_a)
					{
						cb_a(forumListResponse(objPage_a, fields(), rows(), operations()));
						// the list has drawn its toolbar and rows again: what this member may not do is dimmed again
						api.after(0, function()
						{
							if (!m_blnClosed)
							{
								toolbarState();
							}
						});
					});
				},
				cbOnClick: function(arrRow_a, strID_a)
				{
					m_strSelected = String(arrRow_a[0]);
					m_objPicked = selected();
					toolbarState();
				},
				cbOnDblClick: function(arrRow_a, strID_a)
				{
					m_strSelected = String(arrRow_a[0]);
					toolbarState();
					read(selected());
				},
				cbOnOperation: function(strOperation_a, arrRow_a, strID_a)
				{
					if (arrRow_a)
					{
						m_strSelected = String(arrRow_a[0]);
						m_objPicked = selected();
					}
					operation(strOperation_a);
				}
			});
			m_objList = m_objForm.getLister('LIST', 'ITEMS');
			// the list measures its room for its page of rows: once more now that the window is laid out (still on the
			// page of the post picked); after that the list's own pages and search decide the page
			api.after(0, function()
			{
				if (!m_blnClosed && m_objForm && api.isFunction(m_objForm.resize))
				{
					m_objForm.resize();
					toolbarState();
				}
				m_strPick = '';
			});
		}
		else
		{
			m_strPick = '';
			if (api.isFunction(m_objList.setData))
			{
				m_objList.setData(forumListResponse(objData_a, fields(), rows(), operations()));
			}
		}
		toolbarState();
		setStatus(m_objThread.title + '  -  ' + m_objThread.posts + ' post' + (m_objThread.posts === 1 ? '' : 's') + (m_objThread.locked ? '  -  locked' : '') + (m_objThread.pinned ? '  -  pinned' : ''));
	}

	function threadSet(strWhat_a, blnOn_a)
	{
		forumCall(api, strWhat_a, '', '', { thread: m_strThread, on: blnOn_a }, function(objData_a, strError_a)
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
				load('');
			}
		});
	}

	// the toolbar's buttons: dimmed (never hidden) for what this member may not do, or with no post picked
	function toolbarState()
	{
		var blnKeeper = g_objForumSettings.keeper;
		var objPost = selected();

		api.element('#' + m_strFormID, '.ge-operation-POST-OPEN').prop('disabled', objPost === null);
		api.element('#' + m_strFormID, '.ge-operation-POST-REPLY').prop('disabled', (m_objThread === null) || (m_objThread.locked && !blnKeeper));
		api.element('#' + m_strFormID, '.ge-operation-POST-QUOTE').prop('disabled', !enabledFor(objPost, 'QUOTE'));
		api.element('#' + m_strFormID, '.ge-operation-POST-EDIT').prop('disabled', !enabledFor(objPost, 'EDIT'));
		api.element('#' + m_strFormID, '.ge-operation-POST-REMOVE').prop('disabled', !enabledFor(objPost, 'REMOVE'));
		api.element('#' + m_strFormID, '.ge-operation-POST-REPORT').prop('disabled', !enabledFor(objPost, 'REPORT'));
		api.element('#' + m_strFormID, '.ge-operation-THREAD-LOCK').prop('disabled', !blnKeeper);
		api.element('#' + m_strFormID, '.ge-operation-THREAD-PIN').prop('disabled', !blnKeeper);
		api.element('#' + m_strFormID, '.ge-operation-THREAD-REMOVE').prop('disabled', (m_objThread === null) || !(blnKeeper || m_objThread.mine));
		// the post picked is the lit row (the list draws its rows again when it is read again)
		api.element('#' + m_strFormID, '.ge-fhlist .ge-list-row').removeClass('gscr-list-row-selected gecr-list-row-selected');
		if (objPost !== null)
		{
			api.element('#' + m_strFormID, '.ge-fhlist .ge-list-row[data-id="' + objPost.guid + '"]').addClass('gscr-list-row-selected gecr-list-row-selected');
		}
	}

	function who(objPost_a)
	{
		return '#' + objPost_a.number + '  ' + objPost_a.authorname + '  -  ' + forumWhen(objPost_a.created) + (objPost_a.edited ? ' (edited ' + forumWhen(objPost_a.edited) + ')' : '');
	}

	// a post whole (its text and attachments: the list holds only its start), then cb_a(objPost)
	function whole(objPost_a, cb_a)
	{
		forumCall(api, 'post', m_strThread, '', { post: objPost_a.guid }, function(objData_a, strError_a)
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
				cb_a(objData_a);
			}
		});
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
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.7, 1000)), height: Math.round(Math.min((window.innerHeight || 768) * 0.8, 760)) };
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
		api.loadScripts(m_strFormID, [{ name: 'formRenderer', url: (window.g_strJSDir || 'js/') + 'formRenderer.js' }, { name: 'listRenderer', url: (window.g_strJSDir || 'js/') + 'listRenderer.js' }, { name: 'forumInit', url: 'space:forumcommon.js' }], function()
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
					// a post made or changed in another window of this thread: the list read again
					m_fnWatcher = function(objEvent_a)
					{
						if (!m_blnClosed && ((objEvent_a.type === 'post') || (objEvent_a.type === 'thread')) && (objEvent_a.from !== m_strFormID) && (m_objThread !== null))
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
	this.getPosts = function()
	{
		return m_arrPosts;
	};

	this.getSelected = function()
	{
		return m_strSelected;
	};
}
