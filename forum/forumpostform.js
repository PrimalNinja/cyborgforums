// ForumPostForm - writing: a new thread, a reply, a post edited, or a message to a member - one record form laid out by
// formRenderer: the title (a thread) or the recipient and subject (a message), the text, the attachments (a
// multilist: tick off one to leave it out). The text is written in the text editor control in rich mode
// (home/desktop/textEditor.js, a texteditor field): what is typed looks as the post will be drawn, with the editor's
// own row of buttons - Bold, Heading, Subheading, Normal, List, Numbered, Link, Code, Rule. A post is still kept as
// wiki text: forumWikiToRich fills the editor from it, forumRichToWiki reads it back when it is sent (forumcommon.js).
// What is pasted goes in as plain text. The toolbar at the top, the record form's look: Close, Post (dimmed until
// something is written), Attach (the browser's file picker; a picture is put into the text).
// A message can be secured: Picture 1 and Picture 2 (or two JPEGs dropped on the window) are pictures the two members
// share and nobody else has; the subject and text are then encoded on the page under them (forumcommon.js, the key
// login's scheme with pictures of its own) and the server keeps an address list it cannot read. Plain takes the
// pictures away again. A secured message carries no attachments.
// Parameters: { mode: 'newthread' | 'reply' | 'edit' | 'message', board | thread | post (the post record) | to,
// text (to start with), keys (the ROMs a secured message being answered was opened with), cbOnSaved(objResult) }. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumPostForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_strMode = String(m_objParameters.mode || 'reply');
	var m_objPost = m_objParameters.post || null;
	var m_blnClosed = false;
	var m_blnSaving = false;
	var m_objFormRenderer = null;
	var m_arrAttachments = (m_objPost && m_objPost.attachments) ? m_objPost.attachments.slice(0) : [];	// uploaded (or already on the post): { guid, name, size, kind }
	var m_arrPictures = [null, null];		// a secured message's two pictures (bytes), as they are put in
	var m_objKeys = m_objParameters.keys || null;	// their ROMs once both are in and usable (or handed over by the message being answered)
	var m_objRange = null;				// where the caret last was in the text, for a button that takes the focus away
	var m_arrOperations = [
		{ code: 'BOLD', caption: '<strong>B</strong>' },
		{ code: 'HEADING', caption: 'Heading' },
		{ code: 'SUBHEADING', caption: 'Subheading' },
		{ code: 'NORMAL', caption: 'Normal' },
		{ code: 'LIST', caption: 'List' },
		{ code: 'NUMBERED', caption: 'Numbered' },
		{ code: 'LINK', caption: 'Link' },
		{ code: 'CODE', caption: 'Code' },
		{ code: 'RULE', caption: 'Rule' }
	];

	// ============================================================
	// PRIVATE
	// ============================================================

	function attachmentGuids()
	{
		var arrResult = [];
		var intI = 0;
		for (intI = 0; intI < m_arrAttachments.length; intI++)
		{
			arrResult.push(m_arrAttachments[intI].guid);
		}
		return arrResult;
	}

	function attachmentOptions()
	{
		var arrResult = [];
		var intI = 0;
		for (intI = 0; intI < m_arrAttachments.length; intI++)
		{
			arrResult.push({ value: m_arrAttachments[intI].guid, description: m_arrAttachments[intI].name + ' (' + forumSize(m_arrAttachments[intI].size) + ')' });
		}
		return arrResult;
	}

	// the caret (or selection) put back where it last was in the text; at the end when it never was there
	function caretRestore()
	{
		var objEditor = editorElement();
		var objSelection = window.getSelection ? window.getSelection() : null;
		var objRange = m_objRange;

		if ((objEditor.length > 0) && (objSelection !== null))
		{
			objEditor[0].focus();
			if (objRange === null)
			{
				objRange = document.createRange();
				objRange.selectNodeContents(objEditor[0]);
				objRange.collapse(false);
			}
			objSelection.removeAllRanges();
			objSelection.addRange(objRange);
		}
	}

	// the caret (or selection) kept while it is in the text
	function caretSave()
	{
		var objEditor = editorElement();
		var objSelection = window.getSelection ? window.getSelection() : null;

		if ((objEditor.length > 0) && (objSelection !== null) && (objSelection.rangeCount > 0) && objEditor[0].contains(objSelection.getRangeAt(0).commonAncestorContainer))
		{
			m_objRange = objSelection.getRangeAt(0).cloneRange();
		}
	}

	// the editor told its text changed by something other than typing
	function editorChanged()
	{
		caretSave();
		editorElement().trigger('input');
		api.element('#' + m_strFormID, '.ge-fpsave').prop('disabled', false);
	}

	// the rich text editor's box
	function editorElement()
	{
		return api.element('#' + m_strFormID, '.ge-fpform .ge-texteditor-rich');
	}

	// one of the editor's own buttons, done to the selection (or at the caret)
	function editorOperation(strCode_a)
	{
		caretRestore();
		if (strCode_a === 'BOLD')
		{
			document.execCommand('bold', false, null);
		}
		else if (strCode_a === 'HEADING')
		{
			document.execCommand('formatBlock', false, 'H1');
		}
		else if (strCode_a === 'SUBHEADING')
		{
			document.execCommand('formatBlock', false, 'H2');
		}
		else if (strCode_a === 'NORMAL')
		{
			document.execCommand('formatBlock', false, 'DIV');
		}
		else if (strCode_a === 'LIST')
		{
			document.execCommand('insertUnorderedList', false, null);
		}
		else if (strCode_a === 'NUMBERED')
		{
			document.execCommand('insertOrderedList', false, null);
		}
		else if (strCode_a === 'CODE')
		{
			document.execCommand('formatBlock', false, 'PRE');
		}
		else if (strCode_a === 'RULE')
		{
			document.execCommand('insertHorizontalRule', false, null);
		}
		if (strCode_a === 'LINK')
		{
			api.dialogPrompt('The address the link goes to', 'https://', function(strAddress_a)
			{
				var strAddress = String(strAddress_a || '').trim();
				var objSelection = null;

				if (m_blnClosed || (strAddress.length === 0) || (strAddress === 'https://'))
				{
					doNothing();
				}
				else if (!(/^https?:\/\/[^\s"<>|\]]+$/i).test(strAddress))
				{
					api.dialogAlert('A link starts with https:// or http:// and has no spaces.');
				}
				else
				{
					caretRestore();
					objSelection = window.getSelection ? window.getSelection() : null;
					if ((objSelection !== null) && (objSelection.rangeCount > 0) && !objSelection.getRangeAt(0).collapsed)
					{
						document.execCommand('createLink', false, strAddress);
					}
					else
					{
						document.execCommand('insertHTML', false, '<a href="' + api.escapeHTML(strAddress) + '">' + api.escapeHTML(strAddress) + '</a>');
					}
					editorChanged();
				}
			});
		}
		else
		{
			editorChanged();
		}
	}

	function layout()
	{
		var arrChildren = [];

		if (m_strMode === 'newthread')
		{
			arrChildren.push({ id: 'field-post-title', type: 'textbox', name: 'TITLE', caption: 'Title', label: 'Title', required: true, length: 120, container: false });
		}
		if (m_strMode === 'message')
		{
			arrChildren.push({ id: 'field-post-security', type: 'label', name: 'SECURITY', caption: 'Security', label: 'Security', value: '', classes: 'ge-fpsecurity', container: false });
			arrChildren.push({ id: 'field-post-to', type: 'textbox', name: 'TO', caption: 'To', label: 'To (login name)', required: true, length: 60, value: String(m_objParameters.to || ''), container: false });
			arrChildren.push({ id: 'field-post-subject', type: 'textbox', name: 'SUBJECT', caption: 'Subject', label: 'Subject', length: 120, value: String(m_objParameters.subject || ''), container: false });
		}
		arrChildren.push({ id: 'field-post-text', type: 'texteditor', mode: 'RICH', name: 'TEXT', caption: 'Text', label: 'Text', value: '', lines: 10, showstatus: false, placeholder: 'Write here...', operations: m_arrOperations, cbOnOperation: m_objThis.Editor_onOperation, container: false });
		arrChildren.push({ id: 'field-post-attachments', type: 'multilist', name: 'ATTACHMENTS', caption: 'Attachments', label: 'Attachments (up to ' + forumSize(g_objForumSettings.attachmentmax) + ' each: ' + g_objForumSettings.attachmentkinds + ')', options: attachmentOptions(), value: attachmentGuids(), container: false });

		return [{ id: 'section-post', caption: '', containers: [{ id: 'container-post', type: 'verticalcontainer', name: 'POST', caption: '', label: '', children: arrChildren }] }];
	}

	// a picture put in a slot (0 or 1); with both in, the pair is tried as a chat's keys
	function picture(intSlot_a, arrBytes_a, strName_a)
	{
		var objTried = null;

		m_arrPictures[intSlot_a] = arrBytes_a;
		m_objKeys = null;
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
				m_objKeys = objTried.roms;
			}
		}
		secureRefresh();
	}

	function render()
	{
		var strHTML = '';
		var strText = m_objPost ? String(m_objPost.text || '') : String(m_objParameters.text || '');

		strHTML += '<div class="gs-formroot ge-fpcontent">';
		strHTML += '<div class="gs-formbar ge-formbar ge-fptoolbar">';
		strHTML += '<button type="button" class="btn btn-primary ge-rfclose ge-fpclose">Close</button>';
		strHTML += '<button type="button" class="btn btn-primary ge-rfsave ge-fpsave" disabled="disabled">' + ((m_strMode === 'message') ? 'Send' : ((m_strMode === 'edit') ? 'Save' : 'Post')) + '</button>';
		strHTML += '<button type="button" class="btn btn-primary ge-fpattach">Attach</button>';
		if (m_strMode === 'message')
		{
			strHTML += '<button type="button" class="btn btn-primary ge-fppic1">Picture 1</button>';
			strHTML += '<button type="button" class="btn btn-primary ge-fppic2">Picture 2</button>';
			strHTML += '<button type="button" class="btn btn-primary ge-fpplain" disabled="disabled">Plain</button>';
		}
		strHTML += '<div class="gs-formstatus ge-formstatus ge-fpstatus"></div></div>';
		strHTML += '<div class="gs-formfill"><div class="gs-formpanel ge-fpform"></div></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);

		m_objFormRenderer = new window.formRenderer(api, m_strFormID, { layoutSections: layout(), readonly: false, target: 'ge-fpform', onChange: m_objThis.Form_onChange, onFieldChange: m_objThis.Field_onChange });
		m_objFormRenderer.render();
		api.element('#' + m_strFormID, '.ge-fpclose').on('click', m_objThis.CloseButton_onClick);
		api.element('#' + m_strFormID, '.ge-fpsave').on('click', m_objThis.SaveButton_onClick);
		api.element('#' + m_strFormID, '.ge-fpattach').on('click', m_objThis.AttachButton_onClick);
		if (m_strMode === 'message')
		{
			api.element('#' + m_strFormID, '.ge-fppic1').on('click', m_objThis.Picture1Button_onClick);
			api.element('#' + m_strFormID, '.ge-fppic2').on('click', m_objThis.Picture2Button_onClick);
			api.element('#' + m_strFormID, '.ge-fpplain').on('click', m_objThis.PlainButton_onClick);
			forumBindDrop(api, m_strFormID, m_objThis.Form_onDropFile);
			// a member this page already holds chat pictures for: secured from the start (Plain undoes it)
			if (m_objKeys === null)
			{
				m_objKeys = forumSecureKeys(m_objParameters.to);
			}
			secureRefresh();
		}
		// the editor starts with the post being edited (or the text handed over), drawn as it will be
		if (m_objFormRenderer.getEditor('POST', 'TEXT') !== null)
		{
			m_objFormRenderer.getEditor('POST', 'TEXT').setValue(forumWikiToRich(strText));
		}
		editorElement().on('paste', m_objThis.Editor_onPaste);
		// (the caret is watched on the form's panel: the editor rebinds its own box's key and blur events)
		api.element('#' + m_strFormID, '.ge-fpform').on('keyup mouseup focusout', m_objThis.Editor_onCaret);
		if (api.isFunction(api.toolbarFit))
		{
			api.toolbarFit(m_strFormID);
		}
		if ((m_strMode === 'edit') || (String(m_objParameters.text || '').length > 0))
		{
			api.element('#' + m_strFormID, '.ge-fpsave').prop('disabled', false);
		}
	}

	// the post sent as its mode says; cbOnSaved given what the server made
	function save()
	{
		var objData = m_objFormRenderer.getData();
		var strText = forumRichToWiki(editorElement()[0]);
		var arrGuids = (Object.prototype.toString.call(objData.POST__ATTACHMENTS) === '[object Array]') ? objData.POST__ATTACHMENTS : String(objData.POST__ATTACHMENTS || '').split(',').filter(function(strGuid_a)
		{
			return strGuid_a.length > 0;
		});
		var strOperation = '';
		var objContent = { text: strText, attachments: arrGuids };
		var strError = '';
		var strSecured = null;

		if (m_strMode === 'newthread')
		{
			strOperation = 'newthread';
			objContent.board = String(m_objParameters.board || '');
			objContent.title = String(objData.POST__TITLE || '').trim();
			if (objContent.title.length === 0)
			{
				strError = 'A title, please.';
			}
		}
		else if (m_strMode === 'reply')
		{
			strOperation = 'reply'; objContent.thread = String(m_objParameters.thread || '');
		}
		else if (m_strMode === 'edit')
		{
			strOperation = 'edit'; objContent.post = String(m_objPost.guid);
		}
		else
		{
			strOperation = 'send';
			objContent.to = String(objData.POST__TO || '').trim();
			objContent.subject = String(objData.POST__SUBJECT || '').trim();
			if (objContent.to.length === 0)
			{
				strError = 'Someone to send it to, please.';
			}
		}
		if (strText.trim().length === 0)
		{
			strError = 'Some text, please.';
		}
		if ((strError.length === 0) && (m_strMode === 'message') && ((m_arrPictures[0] !== null) !== (m_arrPictures[1] !== null)) && (m_objKeys === null))
		{
			strError = 'One picture is in. Put in the second to secure the message, or press Plain to send it unsecured.';
		}
		if ((strError.length === 0) && (m_strMode === 'message') && (m_objKeys !== null))
		{
			// secured: what leaves this computer is the address list - no subject, no text, no attachments
			if (arrGuids.length > 0)
			{
				strError = 'A secured message carries no attachments. Untick them, or press Plain to send it unsecured.';
			}
			else
			{
				strSecured = forumSecureEncode(m_objKeys, objContent.subject, strText);
				if (strSecured === null)
				{
					strError = 'These pictures could not carry the message. Choose others.';
				}
				else
				{
					objContent = { to: objContent.to, secured: true, text: strSecured };
				}
			}
		}

		if (strError.length > 0)
		{
			api.dialogAlert(strError);
		}
		else if (!m_blnSaving)
		{
			m_blnSaving = true;
			setStatus('Sending...');
			forumCall(api, strOperation, '', '', objContent, function(objResult_a, strError_a, objReply_a)
			{
				m_blnSaving = false;
				if (m_blnClosed)
				{
					doNothing();
				}
				else if (strError_a.length > 0)
				{
					setStatus(''); api.dialogAlert(strError_a);
				}
				else
				{
					// the pictures stay in this page's memory for this member, so the answer opens without putting them in again
					if (strSecured !== null)
					{
						forumSecureRemember(objContent.to, m_objKeys);
					}
					if (m_objFormRenderer && api.isFunction(m_objFormRenderer.clearDirty))
					{
						m_objFormRenderer.clearDirty();
					}
					if (api.isFunction(m_objParameters.cbOnSaved))
					{
						m_objParameters.cbOnSaved(objResult_a, objReply_a);
					}
					api.closeForm(m_strFormID);
				}
			});
		}
	}

	// the toolbar and the Security line as things stand: Plain and Attach dimmed when they do not apply
	function secureRefresh()
	{
		var blnSecured = (m_objKeys !== null);
		var blnAny = blnSecured || (m_arrPictures[0] !== null) || (m_arrPictures[1] !== null);
		var strLine = 'Not secured. To secure it, put in two pictures that you and the other person share and nobody else has (Picture 1, Picture 2, or drop two JPEGs here).';

		if (blnSecured)
		{
			strLine = 'Secured: the subject and text are encoded under your two pictures before they leave this computer. The other person opens it with the same two.';
		}
		else if (blnAny)
		{
			strLine = 'One picture in. A second one secures the message.';
		}
		api.element('#' + m_strFormID, '.ge-fppic1').text((blnSecured || (m_arrPictures[0] !== null)) ? 'Picture 1 (in)' : 'Picture 1');
		api.element('#' + m_strFormID, '.ge-fppic2').text((blnSecured || (m_arrPictures[1] !== null)) ? 'Picture 2 (in)' : 'Picture 2');
		api.element('#' + m_strFormID, '.ge-fpplain').prop('disabled', !blnAny);
		api.element('#' + m_strFormID, '.ge-fpattach').prop('disabled', blnSecured);
		api.element('#' + m_strFormID, '.ge-fpsecurity').text(strLine);
		api.element('#' + m_strFormID, '.ge-fpsecurity').toggleClass('gs-fpsecured', blnSecured);
	}

	function setStatus(strText_a)
	{
		api.setStatus(m_strFormID, strText_a);
	}

	// ============================================================
	// PUBLIC
	// ============================================================

	this.AttachButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		forumPickAndUpload(api, function(objAttachment_a)
		{
			if (!m_blnClosed)
			{
				m_arrAttachments.push(objAttachment_a);
				m_objFormRenderer.setOptions('POST', 'ATTACHMENTS', attachmentOptions());
				m_objFormRenderer.setFieldValue('POST', 'ATTACHMENTS', attachmentGuids());
				if (forumIsPicture(objAttachment_a.kind))
				{
					// a picture goes into the text where the author can move it
					caretRestore();
					document.execCommand('insertHTML', false, '<img class="gscw-image gecw-image" data-image="' + api.escapeHTML(objAttachment_a.guid) + '" src="' + api.escapeHTML(forumFileURL(objAttachment_a.guid)) + '" alt="' + api.escapeHTML(objAttachment_a.name) + '">');
					editorChanged();
				}
				api.element('#' + m_strFormID, '.ge-fpsave').prop('disabled', false);
				setStatus(objAttachment_a.name + ' attached');
			}
		});
	};

	this.CloseButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		if (m_objFormRenderer && m_objFormRenderer.isDirty())
		{
			api.dialogConfirm('Close without posting?', function(blnYes_a)
			{
				if (blnYes_a)
				{
					api.closeForm(m_strFormID);
				}
			});
		}
		else
		{
			api.closeForm(m_strFormID);
		}
	};

	// the caret's place kept as it moves, for the buttons
	this.Editor_onCaret = function(objEvent_a)
	{
		caretSave();
	};

	this.Editor_onOperation = function(strCode_a, strValue_a)
	{
		editorOperation(String(strCode_a));
	};

	// what is pasted goes in as its plain text: nothing from another page's markup is carried in
	this.Editor_onPaste = function(objEvent_a)
	{
		var objOriginal = (objEvent_a && objEvent_a.originalEvent) ? objEvent_a.originalEvent : objEvent_a;
		var objClipboard = (objOriginal && objOriginal.clipboardData) ? objOriginal.clipboardData : (window.clipboardData || null);
		var strText = '';

		if (objClipboard !== null)
		{
			strText = String(objClipboard.getData((objOriginal && objOriginal.clipboardData) ? 'text/plain' : 'Text') || '');
			if (objEvent_a && objEvent_a.preventDefault)
			{
				objEvent_a.preventDefault();
			}
			document.execCommand('insertText', false, strText);
			editorChanged();
		}
	};

	this.Field_onChange = function(strContainerName_a, strFieldName_a, varValue_a)
	{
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
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.6, 860)), height: Math.round(Math.min((window.innerHeight || 768) * 0.8, 760)) };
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
		api.element('#' + m_strFormID, '.ge-fpsave').prop('disabled', !blnDirty_a);
	};

	this.Form_onClick = function()
	{
	};

	this.Form_onDblClick = function(objThis_a, objElement_a, objEvent_a)
	{
	};

	// a file dropped on a message being written: the next empty picture slot
	this.Form_onDropFile = function(objFile_a)
	{
		forumReadPicture(objFile_a, function(arrBytes_a, strName_a)
		{
			if (!m_blnClosed)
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
		api.loadScripts(m_strFormID, [{ name: 'forumInit', url: 'space:forumcommon.js' }, { name: 'textEditor', url: 'desktop:textEditor.js' }], function()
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

	this.PlainButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		m_arrPictures = [null, null];
		m_objKeys = null;
		secureRefresh();
	};

	this.SaveButton_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		save();
	};
}
