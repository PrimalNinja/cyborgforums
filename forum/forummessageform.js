// ForumMessageForm - one message read in full: from, to, when as labels, the text as a wiki field (with the
// attachments as links under it), the toolbar at the top: Close, Reply (ForumPostForm with the sender and subject
// filled in), Remove (this member's copy), Report (a received message), Picture 1 and Picture 2 (dimmed unless the
// message is secured). Reading it marks it read. A secured message arrives as an address list the server could not
// read: it opens with the two pictures the two members share (the buttons, or two JPEGs dropped on the window, either
// order; pictures already put in for that member on this page open it at once), and the answer goes back secured
// under the same two. Parameters: { guid, folder: 'in' | 'out', cbOnChanged() }. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumMessageForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_strGuid = String(m_objParameters.guid || '');
	var m_strFolder = String(m_objParameters.folder || 'in');
	var m_blnClosed = false;
	var m_objMessage = null;
	var m_objFormRenderer = null;
	var m_arrPictures = [null, null];	// a secured message's two pictures (bytes), as they are put in
	var m_objKeys = null;				// the ROMs that opened it
	var m_objOpened = null;				// what it says once opened: { subject, text }

	// ============================================================
	// PRIVATE
	// ============================================================

	function layout()
	{
		return [{ id: 'section-message', caption: '', containers: [{ id: 'container-message', type: 'verticalcontainer', name: 'MESSAGE', caption: '', label: '', children: [
			{ id: 'field-message-from', type: 'label', name: 'FROM', caption: 'From', label: 'From', value: m_objMessage.fromname + ' (' + m_objMessage.fromuser + ')', container: false },
			{ id: 'field-message-to', type: 'label', name: 'TO', caption: 'To', label: 'To', value: m_objMessage.toname + ' (' + m_objMessage.touser + ')', container: false },
			{ id: 'field-message-when', type: 'label', name: 'WHEN', caption: 'When', label: 'When', value: forumWhen(m_objMessage.created) + '  (' + m_objMessage.created + ' UTC)', container: false },
			{ id: 'field-message-subject', type: 'label', name: 'SUBJECT', caption: 'Subject', label: 'Subject', value: shownSubject() + ((m_objMessage.secured === true) ? ((m_objOpened !== null) ? '   (secured: opened with your pictures)' : '') : ''), container: false },
			{ id: 'field-message-text', type: 'wiki', name: 'TEXT', caption: '', label: '', imageurl: FORUM_FILEURL, value: shownText(), container: false }
		] }] }];
	}

	function load()
	{
		forumCall(api, 'message', m_strGuid, '', null, function(objMessage_a, strError_a)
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
				m_objMessage = objMessage_a;
				// a secured message from a member this page already holds chat pictures for opens at once
				if ((m_objMessage.secured === true) && (forumSecureKeys(other()) !== null))
				{
					m_objOpened = forumSecureDecode(forumSecureKeys(other()), m_objMessage.text);
					if (m_objOpened !== null)
					{
						m_objKeys = forumSecureKeys(other());
					}
				}
				render();
				// read now: the lister's unread mark goes
				if (api.isFunction(m_objParameters.cbOnChanged))
				{
					m_objParameters.cbOnChanged();
				}
			}
		});
	}

	// the member at the other end of this message
	function other()
	{
		return (m_strFolder === 'in') ? m_objMessage.fromuser : m_objMessage.touser;
	}

	// a picture put in a slot; with both in, the pair is tried in either order
	function picture(intSlot_a, arrBytes_a, strName_a)
	{
		var objTried = null;
		var objSwapped = null;
		var objOpened = null;

		m_arrPictures[intSlot_a] = arrBytes_a;
		if ((m_arrPictures[0] !== null) && (m_arrPictures[1] !== null))
		{
			objTried = forumSecureRoms(m_arrPictures[0], m_arrPictures[1]);
			if (objTried.error.length > 0)
			{
				m_arrPictures = [null, null];
				api.dialogAlert(objTried.error);
			}
			else
			{
				objOpened = forumSecureDecode(objTried.roms, m_objMessage.text);
				if (objOpened === null)
				{
					objSwapped = forumSecureRoms(m_arrPictures[1], m_arrPictures[0]);
					if (objSwapped.roms !== null)
					{
						objOpened = forumSecureDecode(objSwapped.roms, m_objMessage.text);
						if (objOpened !== null)
						{
							objTried = objSwapped;
						}
					}
				}
				if (objOpened === null)
				{
					m_arrPictures = [null, null];
					api.dialogAlert('Those two pictures do not open this message. It opens with the two the sender used, unchanged.');
				}
				else
				{
					m_objKeys = objTried.roms;
					m_objOpened = objOpened;
					forumSecureRemember(other(), m_objKeys);
					render();
				}
			}
		}
		pictureRefresh();
	}

	function pictureRefresh()
	{
		var blnSecured = (m_objMessage !== null) && (m_objMessage.secured === true);
		var blnOpened = (m_objOpened !== null);

		api.element('#' + m_strFormID, '.ge-fgpic1').prop('disabled', !blnSecured || blnOpened).text((blnOpened || (m_arrPictures[0] !== null)) ? 'Picture 1 (in)' : 'Picture 1');
		api.element('#' + m_strFormID, '.ge-fgpic2').prop('disabled', !blnSecured || blnOpened).text((blnOpened || (m_arrPictures[1] !== null)) ? 'Picture 2 (in)' : 'Picture 2');
	}

	function render()
	{
		var strHTML = '';
		strHTML += '<div class="gs-formroot ge-fgcontent">';
		strHTML += '<div class="gs-formbar ge-formbar"><button type="button" class="btn btn-primary ge-fgclose">Close</button><button type="button" class="btn btn-primary ge-fgreply">Reply</button><button type="button" class="btn btn-primary ge-fgremove">Remove</button><button type="button" class="btn btn-primary ge-fgreport"' + ((m_strFolder === 'in') ? '' : ' disabled="disabled"') + '>Report</button><button type="button" class="btn btn-primary ge-fgpic1" disabled="disabled">Picture 1</button><button type="button" class="btn btn-primary ge-fgpic2" disabled="disabled">Picture 2</button><div class="gs-formstatus ge-formstatus"></div></div>';
		strHTML += '<div class="gs-formfill"><div class="gs-formpanel ge-fgform"></div></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		m_objFormRenderer = new window.formRenderer(api, m_strFormID, { layoutSections: layout(), readonly: true, target: 'ge-fgform' });
		m_objFormRenderer.render();
		api.element('#' + m_strFormID, '.ge-fgclose').on('click', m_objThis.CloseButton_onClick);
		api.element('#' + m_strFormID, '.ge-fgreply').on('click', m_objThis.ReplyButton_onClick);
		api.element('#' + m_strFormID, '.ge-fgremove').on('click', m_objThis.RemoveButton_onClick);
		api.element('#' + m_strFormID, '.ge-fgreport').on('click', m_objThis.ReportButton_onClick);
		api.element('#' + m_strFormID, '.ge-fgpic1').on('click', m_objThis.Picture1Button_onClick);
		api.element('#' + m_strFormID, '.ge-fgpic2').on('click', m_objThis.Picture2Button_onClick);
		if (m_objMessage.secured === true)
		{
			forumBindDrop(api, m_strFormID, m_objThis.Form_onDropFile);
		}
		pictureRefresh();
		api.setStatus(m_strFormID, shownSubject());
	}

	// what the window shows as the subject and the text: a secured message's own once opened, else how to open it
	function shownSubject()
	{
		return (m_objOpened !== null) ? ((m_objOpened.subject.length > 0) ? m_objOpened.subject : '(no subject)') : String(m_objMessage.subject);
	}

	function shownText()
	{
		var strResult = '';

		if (m_objMessage.secured !== true)
		{
			strResult = forumSafeWiki(m_objMessage.text) + forumAttachmentsWiki(m_objMessage.attachments);
		}
		else if (m_objOpened !== null)
		{
			strResult = forumSafeWiki(m_objOpened.text);
		}
		else
		{
			strResult = "'''This message is secured.'''\n\nIt was encoded under two pictures before it left the sender's computer; the forum holds only an address list. Put in the two pictures you share with " + forumSafeWiki(other()) + " (Picture 1 and Picture 2, or drop the two JPEGs here) to read it.";
		}

		return strResult;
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

	this.Form_getWindowSize = function()
	{
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.55, 800)), height: Math.round(Math.min((window.innerHeight || 768) * 0.65, 620)) };
	};

	this.Form_isDirty = function()
	{
		return false;
	};

	this.Form_onBeforeClose = function()
	{
		m_blnClosed = true;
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

	// a file dropped on a secured message: the next empty picture slot
	this.Form_onDropFile = function(objFile_a)
	{
		forumReadPicture(objFile_a, function(arrBytes_a, strName_a)
		{
			if (!m_blnClosed && (m_objOpened === null))
			{
				picture(((m_arrPictures[0] === null) || (m_arrPictures[1] !== null)) ? 0 : 1, arrBytes_a, strName_a);
			}
		});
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

	this.Picture1Button_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		forumPickPicture(function(arrBytes_a, strName_a)
		{
			if (!m_blnClosed)
			{
				picture(0, arrBytes_a, strName_a);
			}
		});
	};

	this.Picture2Button_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		forumPickPicture(function(arrBytes_a, strName_a)
		{
			if (!m_blnClosed)
			{
				picture(1, arrBytes_a, strName_a);
			}
		});
	};

	this.RemoveButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		api.dialogConfirm('Remove this message from your folder?', function(blnYes_a)
		{
			if (blnYes_a)
			{
				forumCall(api, 'deletemessage', '', '', { guid: m_strGuid }, function(objData_a, strError_a)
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
						if (api.isFunction(m_objParameters.cbOnChanged))
						{
							m_objParameters.cbOnChanged();
						}
						api.closeForm(m_strFormID);
					}
				});
			}
		});
	};

	this.ReplyButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		var strTo = other();
		var strName = (m_strFolder === 'in') ? m_objMessage.fromname : m_objMessage.toname;
		var blnSecured = (m_objMessage.secured === true);
		var strSubject = shownSubject();
		var strQuote = blnSecured ? ((m_objOpened !== null) ? m_objOpened.text : '') : String(m_objMessage.text);
		var strReSubject = (blnSecured && (m_objOpened === null)) ? '' : (((strSubject.indexOf('Re: ') === 0) ? '' : 'Re: ') + strSubject);

		// a secured message is answered under the same two pictures (the ROMs handed on, in this page's memory)
		api.openApplicationForm(m_objThis, 'ForumPostForm', 'REPLY - ' + strSubject.toUpperCase(), { mode: 'message', to: strTo, subject: strReSubject, keys: m_objKeys,
			text: (strQuote.length > 0) ? ("'''" + strName + " wrote:'''\n<code>" + strQuote.substring(0, 1000) + "</code>\n\n") : '',
			cbOnSaved: function()
			{
				if (!m_blnClosed)
				{
					forumNotify({ type: 'message', from: m_strFormID });
					api.setStatus(m_strFormID, 'Reply sent');
				}
			} });
	};

	this.ReportButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		api.dialogPrompt('Why should the keepers look at this message?', '', function(strReason_a)
		{
			if (strReason_a !== null)
			{
				forumCall(api, 'report', '', '', { message: m_strGuid, reason: String(strReason_a || '') }, function(objData_a, strError_a, objReply_a)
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
						api.setStatus(m_strFormID, objReply_a.message);
					}
				});
			}
		});
	};
}
