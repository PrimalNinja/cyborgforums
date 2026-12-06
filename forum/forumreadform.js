// ForumReadForm - one post of a thread in a window of its own (a thread's lister opens one for each post read, so
// several can be side by side). The post is drawn as a wiki field (pictures and files from the forum). Its toolbar:
// Close, then Reply, Quote, Edit, Remove and Report (buttons only; who wrote the post and when is a line of the form
// above it) - the thread's own operations on this post, done by the thread's
// window (dimmed, never hidden, when they are not this member's to use). A change of direction in a post is the wiki's
// control (a line  - - rtl - - : what follows is a div drawn right to left, the shell's rtlo class; js/cyborgWiki.js).
// Parameters: { post, rights: { reply, quote, edit, remove, report }, cbOnOperation(strOperation_a, objPost_a) }. ES5.
// (c) 2026 Cyborg Unicorn Pty Ltd.
function ForumReadForm(strFormID_a, objAPI_a, objParameters_a)
{
	var m_objThis = this;
	var m_strFormID = strFormID_a;
	var api = objAPI_a;
	var m_objParameters = objParameters_a || {};
	var m_objPost = m_objParameters.post || null;
	var m_objRights = m_objParameters.rights || {};
	var m_blnClosed = false;
	var m_objReader = null;
	var m_arrButtons = [
		{ code: 'POST-REPLY', caption: 'Reply', right: 'reply' },
		{ code: 'POST-QUOTE', caption: 'Quote', right: 'quote' },
		{ code: 'POST-EDIT', caption: 'Edit', right: 'edit' },
		{ code: 'POST-REMOVE', caption: 'Remove', right: 'remove' },
		{ code: 'POST-REPORT', caption: 'Report', right: 'report' }
	];

	// ============================================================
	// PRIVATE
	// ============================================================

	function build()
	{
		var strHTML = '';
		var arrChildren = [];
		var intI = 0;

		strHTML += '<div class="gs-formroot ge-frcontent">';
		strHTML += '<div class="gs-formbar ge-formbar ge-frtoolbar">';
		strHTML += '<button type="button" class="btn btn-primary ge-frclose">Close</button>';
		for (intI = 0; intI < m_arrButtons.length; intI++)
		{
			strHTML += '<button type="button" class="btn btn-primary ge-froperation ge-fr-' + m_arrButtons[intI].code + '" data-operation="' + m_arrButtons[intI].code + '"' + ((m_objRights[m_arrButtons[intI].right] === true) ? '' : ' disabled="disabled"') + '>' + m_arrButtons[intI].caption + '</button>';
		}
		strHTML += '</div>';
		// who wrote it and when: a line of the form, above the post (the toolbar holds buttons only)
		strHTML += '<div class="gs-formstatus ge-formstatus ge-frstatus"></div>';
		strHTML += '<div class="gs-formfill"><div class="gs-formpanel ge-frform"></div></div>';
		strHTML += '</div>';
		api.element('#' + m_strFormID, '.ge-formbody').html(strHTML);
		api.element('#' + m_strFormID, '.ge-frclose').on('click', m_objThis.Close_onClick);
		api.element('#' + m_strFormID, '.ge-froperation').on('click', m_objThis.Operation_onClick);
		if (m_objPost === null)
		{
			api.element('#' + m_strFormID, '.ge-frform').html('<div class="gs-formmessage">No post.</div>');
		}
		else
		{
			if (m_objPost.deleted)
			{
				arrChildren.push({ id: 'field-post-' + m_objPost.guid + '-gone', type: 'instructionaltext', name: 'GONE', caption: '(removed)', label: '(removed)', container: false });
			}
			else
			{
				arrChildren.push({ id: 'field-post-' + m_objPost.guid + '-text', type: 'wiki', name: 'TEXT', caption: '', label: '', container: false, imageurl: FORUM_FILEURL, value: forumSafeWiki(m_objPost.text) + forumAttachmentsWiki(m_objPost.attachments) });
			}
			m_objReader = new window.formRenderer(api, m_strFormID, { readonly: true, target: 'ge-frform', layoutSections: [
				{ id: 'section-post-' + m_objPost.guid, caption: '', collapsible: false, collapsed: false, containers: [
					{ id: 'container-post-' + m_objPost.guid, type: 'verticalcontainer', name: 'P' + m_objPost.number, caption: '', label: '', children: arrChildren }
				] }
			] });
			m_objReader.render();
			api.setStatus(m_strFormID, '#' + m_objPost.number + '  ' + m_objPost.authorname + '  -  ' + forumWhen(m_objPost.created) + (m_objPost.edited ? ' (edited ' + forumWhen(m_objPost.edited) + ')' : ''));
		}
		api.toolbarFit(m_strFormID);
	}

	// ============================================================
	// PUBLIC
	// ============================================================

	this.Close_onClick = function(objThis_a, objElement_a, objEvent_a)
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
		return { width: Math.round(Math.min((window.innerWidth || 1024) * 0.6, 860)), height: Math.round(Math.min((window.innerHeight || 768) * 0.75, 700)) };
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

	this.Form_onFocus = function(objParameters_a)
	{
	};

	this.Form_onLoad = function()
	{
		api.loadScripts(m_strFormID, [{ name: 'formRenderer', url: (window.g_strJSDir || 'js/') + 'formRenderer.js' }, { name: 'forumInit', url: 'space:forumcommon.js' }], function()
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

	// for tests
	this.getPost = function()
	{
		return m_objPost;
	};

	// one of the post's operations: the thread's window does it (it knows the thread); a post removed or edited is no
	// longer what this window shows, so the window closes
	this.Operation_onClick = function(objThis_a, objElement_a, objEvent_a)
	{
		var strOperation = String((objThis_a && objThis_a.currentTarget) ? objThis_a.currentTarget.getAttribute('data-operation') : '');

		if ((strOperation.length > 0) && api.isFunction(m_objParameters.cbOnOperation))
		{
			m_objParameters.cbOnOperation(strOperation, m_objPost);
			if ((strOperation === 'POST-REMOVE') || (strOperation === 'POST-EDIT'))
			{
				api.closeForm(m_strFormID);
			}
		}
	};
}
