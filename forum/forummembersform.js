// ForumMembersForm - the members and this member's forum contacts, a lister form: Profile (ForumProfileForm; a double
// tap too), Message (ForumPostForm), Add contact / Remove contact, Find (words asked for: name, display name, about),
// and Everyone / Contacts to switch lists. Contacts are a list kept inside the forum - nothing reaches anything
// outside the site. Parameters: { list: 'contacts' | 'members' }. Both lists are paged, searched and ordered by
// the server: the list holds one page, each member marked contact or not. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumMembersForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_blnClosed = false;
	var m_strList = (m_objParameters.list === 'members') ? 'members' : 'contacts';
	var m_strWords = '';
	var m_arrMembers = [];			// the page the list shows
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
		strHTML += '<div class="gs-formroot ge-fucontent">';
		strHTML += '<div class="gs-formstatus ge-formstatus ge-fustatus"></div>';
		strHTML += '<div class="gs-formlist ge-fulist"></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objContent.limit = parseInt(g_objForumSettings.pagesize, 10) || 25;
		load('');
	}

	function contact(strOperation_a, objMember_a)
	{
		forumCall(api, strOperation_a, '', '', { user: objMember_a.username }, function(objData_a, strError_a, objReply_a)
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
				forumNotify({ type: 'contact', from: m_strFormID });
				load(objReply_a.message);
			}
		});
	}

	// a page of the list shown - this member's contacts, or everyone (those the words found when Find gave some);
	// objContent_a: forumListContent's - kept, then cb_a(objData)
	function fetch(objContent_a, cb_a)
	{
		forumCall(api, (m_strList === 'contacts') ? 'contacts' : 'members', '', '', { words: m_strWords, offset: objContent_a.offset, limit: objContent_a.limit, search: objContent_a.search, order: objContent_a.order }, function(objData_a, strError_a)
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
				m_arrMembers = objData_a.items;
				m_objContent = { offset: objData_a.offset, limit: objData_a.limit, search: String(objContent_a.search || ''), order: objContent_a.order || [] };
				cb_a(objData_a);
			}
		});
	}

	function fields()
	{
		var arrResult = [
			{ code: 'CODE', caption: 'Code', visible: false },
			{ code: 'ALIAS', caption: 'Name', type: 'STRING', visible: true, sortable: true, width: '22%' },
			{ code: 'USERNAME', caption: 'Login', type: 'STRING', visible: true, sortable: true, width: '18%' },
			{ code: 'ABOUT', caption: 'About', type: 'STRING', visible: true, sortable: false },
			{ code: 'SINCE', caption: 'Since', type: 'STRING', visible: true, sortable: true, width: '14%' },
			{ code: 'CONTACT', caption: 'Contact', type: 'STRING', visible: true, sortable: true, width: '11%' }
		];

		// keepers only: how each member last connected, and when
		if (g_objForumSettings.keeper === true)
		{
			arrResult[1].width = '16%';
			arrResult[2].width = '13%';
			arrResult[4].width = '11%';
			arrResult[5].width = '9%';
			arrResult.push({ code: 'CONNECTEDBY', caption: 'Connected by', type: 'STRING', visible: true, sortable: true, width: '15%' });
			arrResult.push({ code: 'LASTCONNECTED', caption: 'Last connected', type: 'STRING', visible: true, sortable: true, width: '16%' });
		}

		return arrResult;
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
			setStatus(strStatus_a || ((objData_a.total === 0) ? ((m_strList === 'contacts') ? 'No contacts yet - find a member under Everyone' : 'Nobody matches') : (objData_a.total + ' member' + (objData_a.total === 1 ? '' : 's') + ((m_strWords.length > 0) ? ' matching ' + m_strWords : ''))));
		});
	}

	function operation(strOperation_a)
	{
		var objMember = selected();
		var blnMe = (objMember !== null) && (objMember.username === g_objForumSettings.me.username);

		if ((strOperation_a === 'MEM-PROFILE') && (objMember !== null))
		{
			api.openApplicationForm(m_objThis, 'ForumProfileForm', blnMe ? 'MY PROFILE' : 'MEMBER - ' + objMember.username.toUpperCase(), { user: blnMe ? '' : objMember.username });
		}
		else if ((strOperation_a === 'MEM-MESSAGE') && (objMember !== null))
		{
			if (blnMe)
			{
				api.dialogAlert('That is you.');
			}
			else
			{
				api.openApplicationForm(m_objThis, 'ForumPostForm', 'NEW MESSAGE', { mode: 'message', to: objMember.username, cbOnSaved: function()
				{
					if (!m_blnClosed)
					{
						forumNotify({ type: 'message', from: m_strFormID });
						setStatus('Message sent');
					}
				} });
			}
		}
		else if ((strOperation_a === 'MEM-CONTACTADD') && (objMember !== null))
		{
			if (blnMe)
			{
				api.dialogAlert('That is you.');
			}
			else if (objMember.contact === true)
			{
				api.dialogAlert(objMember.alias + ' is a contact already.');
			}
			else
			{
				contact('contactadd', objMember);
			}
		}
		else if ((strOperation_a === 'MEM-CONTACTREMOVE') && (objMember !== null))
		{
			if (objMember.contact !== true)
			{
				api.dialogAlert(objMember.alias + ' is not a contact.');
			}
			else
			{
				contact('contactremove', objMember);
			}
		}
		else if (strOperation_a === 'MEM-FIND')
		{
			api.dialogPrompt('Find a member by name, display name or about', m_strWords, function(strWords_a)
			{
				if (strWords_a !== null)
				{
					m_strWords = String(strWords_a).trim();
					m_strList = 'members';
					m_objList = null;
					m_objContent = { offset: 0, limit: m_objContent.limit, search: '', order: [] };
					load('');
				}
			});
		}
		else if (strOperation_a === 'MEM-LIST')
		{
			m_strList = (m_strList === 'contacts') ? 'members' : 'contacts';
			m_strWords = '';
			m_objList = null;
			m_objContent = { offset: 0, limit: m_objContent.limit, search: '', order: [] };
			load('');
		}
	}

	function operations()
	{
		return [
			{ code: 'MEM-PROFILE', caption: 'Profile', requiresselection: true },
			{ code: 'MEM-MESSAGE', caption: 'Message', requiresselection: true },
			{ code: 'MEM-CONTACTADD', caption: 'Add contact', requiresselection: true },
			{ code: 'MEM-CONTACTREMOVE', caption: 'Remove contact', requiresselection: true },
			{ code: 'MEM-FIND', caption: 'Find', requiresselection: false },
			{ code: 'MEM-LIST', caption: (m_strList === 'contacts') ? 'Everyone' : 'Contacts', requiresselection: false }
		];
	}

	function rows()
	{
		var arrResult = [];
		var arrRow = null;
		var intI = 0;
		var objMember = null;
		for (intI = 0; intI < m_arrMembers.length; intI++)
		{
			objMember = m_arrMembers[intI];
			arrRow = [objMember.username, objMember.alias + (objMember.keeper ? ' (keeper)' : '') + ((objMember.username === g_objForumSettings.me.username) ? ' (you)' : ''), objMember.username, objMember.about || '', String(objMember.since || '').substring(0, 10), (objMember.contact === true) ? 'Y' : ''];
			if (g_objForumSettings.keeper === true)
			{
				arrRow.push(objMember.connectedby || '');
				arrRow.push(String(objMember.lastconnected || '').substring(0, 16));
			}
			arrResult.push(arrRow);
		}
		return arrResult;
	}

	function selected()
	{
		var objResult = null;
		var intI = 0;
		for (intI = 0; intI < m_arrMembers.length; intI++)
		{
			if (m_arrMembers[intI].username === m_strSelected)
			{
				objResult = m_arrMembers[intI];
			}
		}
		if ((objResult === null) && (m_objPicked !== null) && (m_objPicked.username === m_strSelected))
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
		m_objPicked = null;
		m_objForm = api.listForm(m_strFormID, 'ge-fulist', {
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
					operation('MEM-PROFILE');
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
					m_fnWatcher = function(objEvent_a)
					{
						if (!m_blnClosed && ((objEvent_a.type === 'contact') || (objEvent_a.type === 'profile')) && (objEvent_a.from !== m_strFormID))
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
	this.getMembers = function()
	{
		return m_arrMembers;
	};
}
