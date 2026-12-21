'use strict';
'require baseclass';
'require ui';
'require rpc';
'require uci';

/*
 * Lusion — LuCI glue (sidebar, mobile dock, mobile menu panel, tab bar, crumbs)
 *
 * The menu tree is always read from LuCI itself, so firmware-specific groups
 * (VPN, services, …) show up automatically and missing groups never leave
 * empty placeholders behind.
 */

var callUciGet = rpc.declare({ object: 'uci', method: 'get', params: [ 'config', 'section' ], expect: { values: {} } });
var callUciSet = rpc.declare({ object: 'uci', method: 'set', params: [ 'config', 'section', 'values' ] });
var callUciCommit = rpc.declare({ object: 'uci', method: 'commit', params: [ 'config' ] });

var COL_KEY = 'lusion-nav-collapsed';
var HOME_SEG = 'lusion';

var SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
var SVG_CLOSE = '</svg>';

var ICONS = {
	home: SVG_OPEN + '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>' + SVG_CLOSE,
	caret: SVG_OPEN + '<path d="m6 9 6 6 6-6"/>' + SVG_CLOSE,
	status: SVG_OPEN + '<path d="M3 12h4l2.2-6 4.2 12 2.2-6H21"/>' + SVG_CLOSE,
	system: SVG_OPEN + '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>' + SVG_CLOSE,
	services: SVG_OPEN + '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/>' + SVG_CLOSE,
	vpn: SVG_OPEN + '<path d="M12 3 4.5 6v6c0 4.4 3.2 7.7 7.5 9 4.3-1.3 7.5-4.6 7.5-9V6z"/><path d="m9 12 2 2 4-4"/>' + SVG_CLOSE,
	network: SVG_OPEN + '<rect x="9" y="3" width="6" height="5" rx="1.5"/><rect x="3" y="16" width="6" height="5" rx="1.5"/><rect x="15" y="16" width="6" height="5" rx="1.5"/><path d="M12 8v4M6 16v-2h12v2"/>' + SVG_CLOSE,
	firewall: SVG_OPEN + '<path d="M12 3 4.5 6v6c0 4.4 3.2 7.7 7.5 9 4.3-1.3 7.5-4.6 7.5-9V6z"/><path d="M12 8v8M8 12h8"/>' + SVG_CLOSE,
	wireless: SVG_OPEN + '<path d="M2.5 9.5a14 14 0 0 1 19 0M5.5 13a9.5 9.5 0 0 1 13 0M8.6 16.4a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.4" r="1" fill="currentColor" stroke="none"/>' + SVG_CLOSE,
	dhcp: SVG_OPEN + '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M7.6 7.6 11 15.8M16.4 7.6 13 15.8"/>' + SVG_CLOSE,
	logs: SVG_OPEN + '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>' + SVG_CLOSE,
	admin: SVG_OPEN + '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>' + SVG_CLOSE,
	software: SVG_OPEN + '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>' + SVG_CLOSE,
	mount: SVG_OPEN + '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15h18"/><path d="M7 18h.01M10.5 18h.01"/>' + SVG_CLOSE,
	terminal: SVG_OPEN + '<path d="m5 7 5 5-5 5M12 17h7"/>' + SVG_CLOSE,
	reboot: SVG_OPEN + '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>' + SVG_CLOSE,
	logout: SVG_OPEN + '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M8 12h10"/>' + SVG_CLOSE,
	dot: SVG_OPEN + '<circle cx="12" cy="12" r="4"/>' + SVG_CLOSE
};

var ICON_MATCH = [
	[ /dashboard|home|overviewhome/i, 'home' ],
	[ /status/i, 'status' ],
	[ /system/i, 'system' ],
	[ /service/i, 'services' ],
	[ /vpn/i, 'vpn' ],
	[ /firewall/i, 'firewall' ],
	[ /wireless|wifi|wlan|radio/i, 'wireless' ],
	[ /dhcp|dns|host/i, 'dhcp' ],
	[ /route|network|interface/i, 'network' ],
	[ /log/i, 'logs' ],
	[ /admin|password|user/i, 'admin' ],
	[ /software|package/i, 'software' ],
	[ /mount|disk|storage/i, 'mount' ],
	[ /terminal|command/i, 'terminal' ],
	[ /reboot|restart/i, 'reboot' ],
	[ /logout/i, 'logout' ]
];

function esc(s) {
	return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
		return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
	});
}

function iconFor(node) {
	var t = String(node.name || '') + ' ' + String(node.title || '');
	for (var i = 0; i < ICON_MATCH.length; i++)
		if (ICON_MATCH[i][0].test(t))
			return ICONS[ICON_MATCH[i][1]];
	return ICONS.dot;
}

function spanHtml(cls, html) {
	var s = document.createElement('span');
	s.className = cls;
	s.innerHTML = html;
	return s;
}

function readCollapsed() {
	try {
		var v = JSON.parse(localStorage.getItem(COL_KEY) || '[]');
		return Array.isArray(v) ? v : [];
	} catch (e) { return []; }
}

function writeCollapsed(list) {
	try { localStorage.setItem(COL_KEY, JSON.stringify(list)); } catch (e) {}
}

function currentPath() {
	var p = (L.env && L.env.requestpath && L.env.requestpath.length) ? L.env.requestpath
		: ((L.env && L.env.dispatchpath) ? L.env.dispatchpath : []);
	return Array.prototype.slice.call(p || []);
}

/* First navigable leaf URL of a menu node. */
function firstUrl(node, parts) {
	var children = ui.menu.getChildren(node);
	if (!children.length)
		return L.url.apply(L, parts);
	var child = children[0];
	var sub = firstUrl(child, parts.concat([ child.name ]));
	return sub || L.url.apply(L, parts.concat([ child.name ]));
}

return baseclass.extend({
	__init__: function () {
		ui.menu.load().then(L.bind(this.render, this));
	},

	render: function (tree) {
		this.tree = tree || { children: {} };
		var modes = this.tree.children || {};
		this.admin = modes.admin || modes[Object.keys(modes)[0]] || { children: {} };
		this.groups = ui.menu.getChildren(this.admin).filter(function (g) {
			if (g.hidden)
				return false;
			if (g.name === HOME_SEG || g.name === 'logout' || g.name === 'dashboard')
				return false;
			return true;
		});

		this.path = currentPath();
		this.isHome = this.path[1] === HOME_SEG || this.path[1] === 'dashboard' || this.path.length <= 1;

		this.buildSidebar();
		this.buildMobilePanel();
		this.buildDock();
		this.buildCrumbs();
		this.initLang();
		this.renderTabs();
	},

	/* ---------- shared group builder ---------- */

	buildGroup: function (group, ctx) {
		var self = this;
		var collapsed = readCollapsed();
		var gEl = E('div', { 'class': 'ls-group' + (collapsed.indexOf(group.name) >= 0 ? ' collapsed' : ''), 'data-group': group.name });

		var head = E('button', { type: 'button', 'class': 'ls-group-head', 'aria-expanded': collapsed.indexOf(group.name) >= 0 ? 'false' : 'true' }, [
			spanHtml('ls-ico', iconFor(group)),
			E('span', { 'class': 'ls-gtitle' }, [ _(group.title) ]),
			spanHtml('ls-ico ls-caret', ICONS.caret)
		]);
		head.addEventListener('click', function () {
			var isClosed = gEl.classList.toggle('collapsed');
			head.setAttribute('aria-expanded', isClosed ? 'false' : 'true');
			var list = readCollapsed().filter(function (n) { return n !== group.name; });
			if (isClosed)
				list.push(group.name);
			writeCollapsed(list);
		});
		gEl.appendChild(head);

		var ul = E('ul', { 'class': 'ls-sub' });
		var baseParts = [ 'admin', group.name ];
		ui.menu.getChildren(group).forEach(function (child) {
			if (child.hidden)
				return;
			var active = (self.path[1] === group.name && self.path[2] === child.name);
			var a = E('a', {
				'class': 'ls-item' + (active ? ' active' : ''),
				'href': firstUrl(child, baseParts.concat([ child.name ]))
			}, [
				spanHtml('ls-ico', iconFor(child)),
				E('span', { 'class': 'ls-gtitle' }, [ _(child.title) ])
			]);
			ul.appendChild(E('li', {}, [ a ]));
		});
		gEl.appendChild(ul);
		return gEl;
	},

	/* ---------- desktop sidebar ---------- */

	buildSidebar: function () {
		var container = document.querySelector('#topmenu');
		if (!container)
			return;

		container.appendChild(E('a', {
			'class': 'ls-home' + (this.isHome ? ' active' : ''),
			'href': L.url('admin', HOME_SEG, 'overview')
		}, [
			spanHtml('ls-ico', ICONS.home),
			E('span', {}, [ '主页' ])
		]));

		var self = this;
		this.groups.forEach(function (g) {
			container.appendChild(self.buildGroup(g));
		});
		container.style.display = '';
	},

	/* ---------- mobile slide-down panel ---------- */

	buildMobilePanel: function () {
		var container = document.querySelector('#ls-mobile-nav');
		var self = this;
		if (!container)
			return;

		container.appendChild(E('a', {
			'class': 'ls-home' + (this.isHome ? ' active' : ''),
			'href': L.url('admin', HOME_SEG, 'overview')
		}, [
			spanHtml('ls-ico', ICONS.home),
			E('span', {}, [ '主页' ])
		]));

		this.groups.forEach(function (g) {
			container.appendChild(self.buildGroup(g));
		});

		// sidebar foot clone for the mobile panel
		var foot = document.querySelector('#ls-mobile-foot');
		if (foot) {
			var lang = document.querySelector('#ls-lang');
			if (lang) {
				var langClone = E('button', { type: 'button', 'class': 'ls-lang-btn', id: 'ls-lang-mobile' }, [ lang.textContent || '中文' ]);
				langClone.addEventListener('click', function () { lang.click(); });
				foot.appendChild(langClone);
			}
			var logout = document.querySelector('.ls-logout');
			if (logout)
				foot.appendChild(E('a', { 'class': 'ls-logout', 'href': logout.getAttribute('href') }, [ '退出' ]));
		}
	},

	/* ---------- bottom dock (mobile) ---------- */

	buildDock: function () {
		var dock = document.querySelector('#ls-dock');
		if (!dock)
			return;

		var self = this;

		dock.appendChild(E('a', {
			'class': 'ls-dock-item' + (this.isHome ? ' active' : ''),
			'href': L.url('admin', HOME_SEG, 'overview')
		}, [
			spanHtml('ls-ico', ICONS.home),
			E('span', {}, [ '主页' ])
		]));

		this.groups.forEach(function (g) {
			var active = (self.path[1] === g.name && !self.isHome);
			var btn = E('button', {
				type: 'button',
				'class': 'ls-dock-item' + (active ? ' active' : ''),
				'data-dock-group': g.name
			}, [
				spanHtml('ls-ico', iconFor(g)),
				E('span', {}, [ _(g.title) ])
			]);
			btn.addEventListener('click', function () {
				if (window.Lusion && window.Lusion.openMenu)
					window.Lusion.openMenu();
				var target = document.querySelector('#ls-mobile-nav .ls-group[data-group="' + g.name + '"]');
				if (target) {
					if (target.classList.contains('collapsed'))
						target.querySelector('.ls-group-head').click();
					setTimeout(function () { target.scrollIntoView({ block: 'center' }); }, 60);
				}
			});
			dock.appendChild(btn);
		});
	},

	/* ---------- breadcrumb ---------- */

	buildCrumbs: function () {
		var el = document.querySelector('#ls-crumb');
		if (!el)
			return;

		if (this.isHome) {
			el.innerHTML = '<span class="ls-crumb-title">主页</span>';
			return;
		}

		var parts = [];
		var node = this.admin;
		for (var i = 1; i < this.path.length && i <= 3; i++) {
			var child = node && node.children ? node.children[this.path[i]] : null;
			if (!child)
				break;
			parts.push(_(child.title));
			node = child;
		}
		if (!parts.length)
			return;

		el.innerHTML = parts.map(function (p, idx) {
			return idx === parts.length - 1
				? '<span class="ls-crumb-title">' + esc(p) + '</span>'
				: '<span>' + esc(p) + '</span><span class="ls-crumb-sep">›</span>';
		}).join('');
	},

	/* ---------- tab bar (third menu level) ---------- */

	renderTabs: function () {
		var node = this.tree;
		var url = '';
		var dp = (L.env && L.env.dispatchpath) ? L.env.dispatchpath : [];

		if (dp.length >= 3) {
			for (var i = 0; i < 3 && node && node.children; i++) {
				node = node.children[dp[i]];
				url = url + (url ? '/' : '') + dp[i];
			}
			if (node)
				this.renderTabMenu(node, url);
		}
	},

	renderTabMenu: function (tree, url, level) {
		var container = document.querySelector('#tabmenu');
		if (!container)
			return E([]);

		var ul = E('ul', { 'class': 'tabs' });
		var children = ui.menu.getChildren(tree);
		var activeNode = null;
		var dp = (L.env && L.env.dispatchpath) ? L.env.dispatchpath : [];

		children.forEach(function (child) {
			var isActive = (dp[3 + (level || 0)] == child.name);
			ul.appendChild(E('li', { 'class': 'tabmenu-item-%s %s'.format(child.name, isActive ? ' active' : '') }, [
				E('a', { 'href': L.url(url, child.name) }, [ _(child.title) ])
			]));
			if (isActive)
				activeNode = child;
		});

		if (ul.children.length == 0)
			return E([]);

		container.appendChild(ul);
		container.style.display = '';

		if (activeNode)
			this.renderTabMenu(activeNode, url + '/' + activeNode.name, (level || 0) + 1);

		return ul;
	},

	/* ---------- interface language switcher ---------- */

	initLang: function () {
		var btn = document.querySelector('#ls-lang');
		if (!btn)
			return;

		var code = String(document.documentElement.getAttribute('lang') || 'en').toLowerCase();
		btn.textContent = /^zh/.test(code) ? '中文' : code.slice(0, 2).toUpperCase();
		btn.title = '切换 LuCI 界面语言';

		btn.addEventListener('click', function () {
			Promise.all([
				callUciGet('luci', 'languages').catch(function () { return {}; }),
				callUciGet('luci', 'main').catch(function () { return {}; })
			]).then(function (res) {
				var langs = res[0] || {};
				var main = res[1] || {};
				var codes = Object.keys(langs).filter(function (k) {
					return k.charAt(0) !== '.' && /^[A-Za-z]{2,3}([_-][A-Za-z0-9]{2,8})?$/.test(k);
				}).sort();
				if (codes.indexOf('en') < 0)
					codes.unshift('en');
				var cur = main.lang || code;
				var idx = codes.indexOf(cur);
				var next = codes[(idx + 1) % codes.length];
				return callUciSet('luci', 'main', { lang: next })
					.then(function () { return callUciCommit('luci'); })
					.then(function () { window.location.reload(); });
			}).catch(function () {});
		});
	}
});