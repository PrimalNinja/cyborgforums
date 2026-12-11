// ForumProfileForm - a member's profile, a record form laid out by formRenderer. This member's own ({ user: '' }):
// display name (the shell's alias command), about (about), a new password (password) - the toolbar at the top: Close,
// Save (dimmed until something changed). Another member's ({ user: <login name> }): read only, with Message and
// Add contact / Remove contact in the toolbar. The shell keeps the account; the forum shows it. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumProfileForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_blnClosed = false;
	var m_objProfile = null;
	var m_objFormRenderer = null;

	// ============================================================
	// PRIVATE
	// ============================================================

	function layout()
	{
		var blnPasswords = !(window.g_objCyborgShellConfig && (window.g_objCyborgShellConfig.nopasswords === true));
		var arrChildren = [];

		arrChildren.push({ id: 'field-profile-username', type: 'label', name: 'USERNAME', caption: 'Login name', label: 'Login name', value: m_objProfile.username + (m_objProfile.keeper ? '  (keeper)' : ''), container: false });
		arrChildren.push({ id: 'field-profile-since', type: 'label', name: 'SINCE', caption: 'Member since', label: 'Member since', value: String(m_objProfile.since || '').substring(0, 10) + '  -  ' + m_objProfile.posts + ' post' + (m_objProfile.posts === 1 ? '' : 's'), container: false });
		if (m_objProfile.me)
		{
			arrChildren.push({ id: 'field-profile-alias', type: 'textbox', name: 'ALIAS', caption: 'Display name', label: 'Display name (one word: it names your posts)', required: true, length: 40, value: m_objProfile.alias, container: false });
			arrChildren.push({ id: 'field-profile-about', type: 'multilinetextbox', name: 'ABOUT', caption: 'About me', label: 'About me (for the other members)', lines: 4, length: 1000, value: m_objProfile.about, container: false });
			if (blnPasswords)
			{
				arrChildren.push({ id: 'field-profile-oldpassword', type: 'password', name: 'OLDPASSWORD', caption: 'Current password', label: 'Current password (to change it)', container: false });
				arrChildren.push({ id: 'field-profile-newpassword', type: 'password', name: 'NEWPASSWORD', caption: 'New password', label: 'New password (8 or more)', container: false });
			}
		}
		else
		{
			arrChildren.push({ id: 'field-profile-alias', type: 'label', name: 'ALIAS', caption: 'Display name', label: 'Display name', value: m_objProfile.alias, container: false });
			arrChildren.push({ id: 'field-profile-about', type: 'wiki', name: 'ABOUT', caption: 'About', label: 'About', value: String(m_objProfile.about || '').replace(/</g, '&lt;').replace(/>/g, '&gt;') || "''Nothing written yet.''", container: false });
		}

		return [{ id: 'section-profile', caption: m_objProfile.me ? 'My profile' : m_objProfile.alias, containers: [{ id: 'container-profile', type: 'verticalcontainer', name: 'PROFILE', caption: '', label: '', children: arrChildren }] }];
	}

	function load()
	{
		forumCall(api, 'profile', String(m_objParameters.user || ''), '', null, function(objProfile_a, strError_a)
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
				m_objProfile = objProfile_a;
				render();
			}
		});
	}

	function render()
	{
		var strHTML = '';
		strHTML += '<div class="gs-formroot ge-fdcontent">';
		strHTML += '<div class="gs-formbar ge-formbar"><button type="button" class="btn btn-primary ge-rfclose ge-fdclose">Close</button>';
		if (m_objProfile.me)
		{
			strHTML += '<button type="button" class="btn btn-primary ge-rfsave ge-fdsave" disabled="disabled">Save</button>';
		}
		else
		{
			strHTML += '<button type="button" class="btn btn-primary ge-fdmessage">Message</button><button type="button" class="btn btn-primary ge-fdcontact">' + (m_objProfile.contact ? 'Remove contact' : 'Add contact') + '</button>';
		}
		strHTML += '<div class="gs-formstatus ge-formstatus"></div></div>';
		strHTML += '<div class="gs-formfill"><div class="gs-formpanel ge-fdform"></div></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objFormRenderer = new window.formRenderer(api, m_strFormID, { layoutSections: layout(), readonly: !m_objProfile.me, target: 'ge-fdform', onChange: m_objThis.Form_onChange });
		m_objFormRenderer.render();
		api.element('#' + m_strFormID, '.ge-fdclose').on('click', m_objThis.CloseButton_onClick);
		api.element('#' + m_strFormID, '.ge-fdsave').on('click', m_objThis.SaveButton_onClick);
		api.element('#' + m_strFormID, '.ge-fdmessage').on('click', m_objThis.MessageButton_onClick);
		api.element('#' + m_strFormID, '.ge-fdcontact').on('click', m_objThis.ContactButton_onClick);
		api.fitToContent(m_strFormID, '.ge-fdcontent');
	}

	// the display name, the about and (when filled in) the password saved, one after the other, through the shell's own commands
	function save()
	{
		var objData = m_objFormRenderer.getData();
		var strAlias = String(objData.PROFILE__ALIAS || '').trim();
		var strAbout = String(objData.PROFILE__ABOUT || '').replace(/\s+/g, ' ').trim();
		var strOld = String(objData.PROFILE__OLDPASSWORD || '');
		var strNew = String(objData.PROFILE__NEWPASSWORD || '');
		var strError = '';

		if ((strAlias.length === 0) || (/\s/).test(strAlias))
		{
			strError = 'The display name is one word, no spaces.';
		}
		else if (((strOld.length > 0) || (strNew.length > 0)) && ((strOld.length === 0) || (strNew.length < 8)))
		{
			strError = 'To change the password: the current one, and a new one of 8 or more.';
		}

		if (strError.length > 0)
		{
			api.dialogAlert(strError);
		}
		else
		{
			shell('alias ' + strAlias, function()
			{
				g_objForumSettings.me.alias = strAlias;
				shell('about ' + strAbout, function()
				{
					g_objForumSettings.me.about = strAbout;
					if (strNew.length > 0)
					{
						shell('password ' + strOld + ' ' + strNew, function()
						{
							saved();
						});
					}
					else
					{
						saved();
					}
				});
			});
		}
	}

	function saved()
	{
		if (m_objFormRenderer && api.isFunction(m_objFormRenderer.clearDirty))
		{
			m_objFormRenderer.clearDirty();
		}
		api.element('#' + m_strFormID, '.ge-fdsave').prop('disabled', true);
		api.setStatus(m_strFormID, 'Saved');
		forumNotify({ type: 'profile', from: m_strFormID });
		load();
	}

	// a shell command (alias, about, password) run for the member; cb_a() when it took
	function shell(strCommandLine_a, cb_a)
	{
		api.serverCommand(strCommandLine_a, '', function(objReply_a)
		{
			var strError = String(objReply_a.error || '');
			var strMessage = String(objReply_a.message || '');
			if (m_blnClosed)
			{
				doNothing();
			}
			else if (strError.length > 0)
			{
				api.dialogAlert(strError);
			}
			else if (strMessage.indexOf('Blocked') === 0)
			{
				api.dialogAlert(strMessage);
			}
			else
			{
				cb_a(strMessage);
			}
		});
	}

	// ============================================================
	// PUBLIC
	// ============================================================

	this.CloseButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		api.closeForm(m_strFormID);
	};

	this.ContactButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		forumCall(api, m_objProfile.contact ? 'contactremove' : 'contactadd', '', '', { user: m_objProfile.username }, function(objData_a, strError_a, objReply_a)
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
				api.setStatus(m_strFormID, objReply_a.message);
				load();
			}
		});
	};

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
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.45, 640)), height: Math.round(Math.min((window.innerHeight || 768) * 0.7, 620)) };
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
		api.element('#' + m_strFormID, '.ge-fdsave').prop('disabled', !blnDirty_a);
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
					load();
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

	this.MessageButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		api.openApplicationForm(m_objThis, 'ForumPostForm', 'NEW MESSAGE', { mode: 'message', to: m_objProfile.username, cbOnSaved: function()
		{
			if (!m_blnClosed)
			{
				forumNotify({ type: 'message', from: m_strFormID });
				api.setStatus(m_strFormID, 'Message sent');
			}
		} });
	};

	this.SaveButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		save();
	};
}
