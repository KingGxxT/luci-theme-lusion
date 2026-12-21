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
	overview: SVG_OPEN + '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>' + SVG_CLOSE,
	processes: SVG_OPEN + '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v3M14 3v3M10 18v3M14 18v3M3 10h3M3 14h3M18 10h3M18 14h3"/>' + SVG_CLOSE,
	realtime: SVG_OPEN + '<path d="M4 19V5M4 19h16"/><path d="m7 15 3-4 3 3 4-6"/>' + SVG_CLOSE,
	wireguard: SVG_OPEN + '<rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="8.5" cy="12" r="2"/><path d="M13 12h5"/>' + SVG_CLOSE,
	routes: SVG_OPEN + '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a3 3 0 0 0 3-3V7"/>' + SVG_CLOSE,
	swap: SVG_OPEN + '<path d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3-3m-3 3 3 3"/>' + SVG_CLOSE,
	wrench: SVG_OPEN + '<path d="M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3L16.5 8.5"/><path d="M14.5 6.5 17 4"/>' + SVG_CLOSE,
	pon: SVG_OPEN + '<circle cx="6" cy="12" r="2.2"/><path d="M8.2 12H14a3 3 0 1 0-3-3"/><path d="M14 12h6"/>' + SVG_CLOSE,
	iptv: SVG_OPEN + '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="m8 21 4-3 4 3"/>' + SVG_CLOSE,
	mesh: SVG_OPEN + '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M10.7 6.6 6.3 16M13.3 6.6l4.4 9.4M7 18h10"/>' + SVG_CLOSE,
	cloud: SVG_OPEN + '<path d="M7 18h10a4 4 0 0 0 .8-7.9A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18z"/>' + SVG_CLOSE,
	prism: SVG_OPEN + '<path d="M12 3 3 19h18z"/><path d="M12 3v16"/>' + SVG_CLOSE,
	palette: SVG_OPEN + '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.5-1.8-1.7-1.8-3 0-1 .8-1.7 2-1.7H17a4.5 4.5 0 0 0 4.5-4.5C21.5 6 17.2 3 12 3z"/><circle cx="7.5" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="7" r="1" fill="currentColor" stroke="none"/>' + SVG_CLOSE,
	play: SVG_OPEN + '<path d="M7 5v14l11-7z"/>' + SVG_CLOSE,
	clock: SVG_OPEN + '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' + SVG_CLOSE,
	leds: SVG_OPEN + '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>' + SVG_CLOSE,
	chip: SVG_OPEN + '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>' + SVG_CLOSE,
	download: SVG_OPEN + '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 19h16"/>' + SVG_CLOSE,
	timer: SVG_OPEN + '<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M9 2h6M12 2v3"/>' + SVG_CLOSE,
	nodes: SVG_OPEN + '<circle cx="6" cy="7" r="2"/><circle cx="18" cy="7" r="2"/><circle cx="12" cy="18" r="2"/><path d="M8 8l3 8M16 8l-3 8"/>' + SVG_CLOSE,
	reboot: SVG_OPEN + '<path d="M12 3v8"/><path d="M6.3 6.8a8 8 0 1 0 11.4 0"/>' + SVG_CLOSE,
	logout: SVG_OPEN + '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M8 12h10"/>' + SVG_CLOSE,
	dot: SVG_OPEN + '<circle cx="12" cy="12" r="4"/>' + SVG_CLOSE
};

var ICON_MATCH = [
	// child pages: text is "group/child title", so match with the leading slash to avoid
	// confusing a child with a group of the same keyword (e.g. network/network vs network group)
	[ /\/overview|概览/, 'overview' ],
	[ /\/processes|进程/, 'processes' ],
	[ /\/realtime|实时信息/, 'realtime' ],
	[ /wireguard/i, 'wireguard' ],
	[ /\/routes|路由/, 'routes' ],
	[ /\/switch|交换机/, 'swap' ],
	[ /\/diagnostics|诊断/, 'wrench' ],
	[ /\/wireless|无线/, 'wireless' ],
	[ /\/dhcp/i, 'dhcp' ],
	[ /\/dns|动态域名/i, 'cloud' ],
	[ /zte-pon|\/pon|pon|光模块/i, 'pon' ],
	[ /iptv/i, 'iptv' ],
	[ /mesh|组网/i, 'mesh' ],
	[ /sqm/i, 'overview' ],
	[ /prism|路由与地理库/i, 'prism' ],
	[ /lumen/i, 'cloud' ],
	[ /natmap|portfwd|端口转发|反向代理/i, 'nodes' ],
	[ /design|theme|主题|外观/i, 'palette' ],
	[ /cpufreq/i, 'chip' ],
	[ /crontab|scheduled|计划/i, 'timer' ],
	[ /leds|\/led/i, 'leds' ],
	[ /flash|backup|备份|固件/i, 'download' ],
	[ /startup|启动/i, 'play' ],
	[ /ttyd|terminal|终端/i, 'terminal' ],
	[ /reboot|restart|重启/i, 'reboot' ],
	[ /\/admin|password|管理权|密码/i, 'admin' ],
	[ /software|package|软件包/i, 'software' ],
	[ /\/mounts|mount|挂载/i, 'mount' ],
	[ /\/logs|log|日志/i, 'logs' ],
	[ /firewall|防火墙/i, 'firewall' ],
	[ /\/network|interface|接口/i, 'network' ],
	// groups / fallback by title
	[ /dashboard|home|overviewhome/i, 'home' ],
	[ /status|状态/i, 'status' ],
	[ /system|系统/i, 'system' ],
	[ /service|服务/i, 'services' ],
	[ /vpn/i, 'vpn' ],
	[ /network|网络/i, 'network' ],
	[ /logout/i, 'logout' ]
];

function esc(s) {
	return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
		return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
	});
}

function iconFor(node, parent) {
	var t = (parent ? String(parent) + '/' : '') + String(node.name || '') + ' ' + String(node.title || '');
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
	var children = ui.menu.getChildren(node).filter(function (c) { return !c.hidden; });
	if (!children.length)
		return node.action ? L.url.apply(L, parts) : null;
	for (var i = 0; i < children.length; i++) {
		var child = children[i];
		var sub = firstUrl(child, parts.concat([ child.name ]));
		if (sub)
			return sub;
	}
	return null;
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
		this.initTheme();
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
				spanHtml('ls-ico', iconFor(child, group.name)),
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

		/* popup listing the second-level menu of the tapped dock module */
		var pop = document.querySelector('#ls-dock-pop');
		if (!pop) {
			pop = E('div', { 'class': 'ls-dock-pop', id: 'ls-dock-pop', role: 'menu', hidden: true });
			document.body.appendChild(pop);
		}
		var caret = document.querySelector('#ls-dock-pop-caret');
		if (!caret) {
			caret = E('span', { 'class': 'ls-dock-pop-caret', id: 'ls-dock-pop-caret', 'aria-hidden': 'true' });
			document.body.appendChild(caret);
		}

		var openItem = null;

		function closePop() {
			if (openItem)
				openItem.classList.remove('open');
			openItem = null;
			pop.hidden = true;
			pop.style.left = '';
			pop.style.bottom = '';
			caret.hidden = true;
		}

		function positionPop(item) {
			var r = item.getBoundingClientRect();
			var vw = window.innerWidth, vh = window.innerHeight;
			pop.hidden = false;
			caret.hidden = false;
			var pw = pop.offsetWidth, ph = pop.offsetHeight;
			var cx = r.left + r.width / 2;
			var left = Math.max(12, Math.min(vw - pw - 12, cx - pw / 2));
			var bottom = vh - r.top + 12;
			/* keep the popup fully on screen vertically */
			if (vh - bottom - ph < 10)
				bottom = Math.max(10, vh - ph - 10);
			pop.style.left = left + 'px';
			pop.style.bottom = bottom + 'px';
			caret.style.left = Math.round(left + Math.max(20, Math.min(pw - 20, cx - left))) + 'px';
			caret.style.bottom = (bottom - 7) + 'px';
		}

		function openPop(item, group) {
			var children = ui.menu.getChildren(group).filter(function (c) { return !c.hidden; });

			while (pop.firstChild)
				pop.removeChild(pop.firstChild);

			pop.appendChild(E('div', { 'class': 'ls-dock-pop-title' }, [ _(group.title) ]));

			children.forEach(function (child) {
				var parts = [ 'admin', group.name, child.name ];
				var href = firstUrl(child, parts) || L.url.apply(L, parts);
				var active = (self.path[1] === group.name && self.path[2] === child.name);
				pop.appendChild(E('a', {
					'class': 'ls-dock-pop-item' + (active ? ' active' : ''),
					'href': href,
					'role': 'menuitem',
					'data-dock-child': child.name
				}, [
					spanHtml('ls-ico', iconFor(child, group.name)),
					E('span', { 'class': 'ls-dock-pop-label' }, [ _(child.title) ])
				]));
			});

			openItem = item;
			item.classList.add('open');
			positionPop(item);
		}

		this.groups.forEach(function (g) {
			var active = (self.path[1] === g.name && !self.isHome);
			dock.appendChild(E('button', {
				'type': 'button',
				'class': 'ls-dock-item' + (active ? ' active' : ''),
				'data-dock-group': g.name,
				'aria-haspopup': 'menu',
				'aria-expanded': 'false'
			}, [
				spanHtml('ls-ico', iconFor(g)),
				E('span', {}, [ _(g.title) ])
			]));
		});

		dock.addEventListener('click', function (ev) {
			var item = ev.target.closest ? ev.target.closest('[data-dock-group]') : null;
			if (!item)
				return;
			ev.preventDefault();
			if (openItem === item) {
				item.setAttribute('aria-expanded', 'false');
				closePop();
				return;
			}
			if (openItem)
				openItem.setAttribute('aria-expanded', 'false');
			var gname = item.getAttribute('data-dock-group');
			var group = self.groups.filter(function (g) { return g.name === gname; })[0];
			if (!group)
				return;
			item.setAttribute('aria-expanded', 'true');
			openPop(item, group);
		});

		document.addEventListener('click', function (ev) {
			if (!openItem)
				return;
			if (pop.contains(ev.target) || dock.contains(ev.target))
				return;
			if (openItem)
				openItem.setAttribute('aria-expanded', 'false');
			closePop();
		});
		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape' && openItem) {
				openItem.setAttribute('aria-expanded', 'false');
				closePop();
			}
		});
		window.addEventListener('resize', function () { if (openItem) positionPop(openItem); });
		window.addEventListener('scroll', function (ev) {
			if (!openItem || pop.contains(ev.target))
				return;
			positionPop(openItem);
		}, true);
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

	/* ---------- installed theme switcher ---------- */

	initTheme: function () {
		/* remove the cache-busting marker after a forced theme refresh */
		try {
			var u = new URL(window.location.href);
			if (u.searchParams.has('_ls_theme_refresh')) {
				u.searchParams.delete('_ls_theme_refresh');
				window.history.replaceState(null, '', u.pathname + u.search + u.hash);
			}
		} catch (e) {}

		var wrap = document.querySelector('#ls-theme-picker');
		if (!wrap)
			return;
		var btn = wrap.querySelector('#ls-theme-btn');
		var pop = wrap.querySelector('#ls-theme-pop');
		var list = wrap.querySelector('#ls-theme-list');
		var nameEl = wrap.querySelector('.ls-theme-name');
		if (!btn || !pop || !list)
			return;

		var currentPath = '';
		var loaded = false;

		function setOpen(open) {
			pop.hidden = !open;
			btn.setAttribute('aria-expanded', open ? 'true' : 'false');
			wrap.classList.toggle('open', !!open);
		}

		function render(themes, main) {
			currentPath = main.mediaurlbase || '';
			while (list.firstChild)
				list.removeChild(list.firstChild);

			themes.forEach(function (t) {
				var active = t.path === currentPath;
				var item = document.createElement('button');
				item.type = 'button';
				item.className = 'ls-theme-item' + (active ? ' active' : '');
				item.setAttribute('role', 'option');
				item.setAttribute('aria-selected', active ? 'true' : 'false');
				item.setAttribute('data-path', t.path);
				item.setAttribute('data-name', t.name);

				var label = document.createElement('span');
				label.className = 'ls-theme-item-name';
				label.textContent = t.name;
				item.appendChild(label);

				if (active) {
					var check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
					check.setAttribute('class', 'ls-theme-check');
					check.setAttribute('viewBox', '0 0 24 24');
					check.setAttribute('fill', 'none');
					check.setAttribute('stroke', 'currentColor');
					check.setAttribute('stroke-width', '2.2');
					check.setAttribute('stroke-linecap', 'round');
					check.setAttribute('stroke-linejoin', 'round');
					check.setAttribute('aria-hidden', 'true');
					var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
					path.setAttribute('d', 'm5 12.5 4.5 4.5L19 7.5');
					check.appendChild(path);
					item.appendChild(check);
				}
				list.appendChild(item);
			});
		}

		function loadThemes() {
			return Promise.all([
				callUciGet('luci', 'themes').catch(function () { return {}; }),
				callUciGet('luci', 'main').catch(function () { return {}; })
			]).then(function (res) {
				var raw = res[0] || {};
				var main = res[1] || {};
				var names = Object.keys(raw).filter(function (k) {
					return k.charAt(0) !== '.' && typeof raw[k] === 'string' && /^\/luci-static\/[A-Za-z0-9._-]+$/.test(raw[k]);
				}).sort();
				/* keep only themes whose static directory really exists (HEAD -> not 404) */
				return Promise.all(names.map(function (n) {
					var p = raw[n];
					return fetch(p + '/', { method: 'HEAD', credentials: 'same-origin' }).then(function (r) {
						return r.status !== 404 ? { name: n, path: p } : null;
					}).catch(function () { return { name: n, path: p }; });
				})).then(function (arr) {
					var themes = arr.filter(Boolean);
					var cur = themes.filter(function (t) { return t.path === main.mediaurlbase; })[0];
					if (cur && nameEl) {
						nameEl.textContent = cur.name;
						btn.setAttribute('data-current', cur.name);
						btn.setAttribute('title', '当前主题：' + cur.name + '，点击切换');
						btn.setAttribute('aria-label', '当前主题：' + cur.name + '，点击切换');
					}
					render(themes, main);
					loaded = true;
				});
			});
		}

		btn.addEventListener('click', function (ev) {
			ev.stopPropagation();
			var willOpen = pop.hidden;
			setOpen(willOpen);
			if (willOpen && !loaded) {
				list.innerHTML = '<div class="ls-theme-loading">正在读取主题列表…</div>';
				loadThemes().catch(function () {
					list.innerHTML = '<div class="ls-theme-loading">读取主题列表失败</div>';
				});
			}
		});

		list.addEventListener('click', function (ev) {
			var item = ev.target.closest ? ev.target.closest('.ls-theme-item') : null;
			if (!item)
				return;
			var path = item.getAttribute('data-path') || '';
			if (!path)
				return;
			if (path === currentPath) {
				setOpen(false);
				return;
			}
			wrap.classList.add('switching');
			btn.disabled = true;
			setOpen(false);
			callUciSet('luci', 'main', { mediaurlbase: path })
				.then(function () { return callUciCommit('luci'); })
				.then(function () {
					/* POST to the current URL forces a network reload without cache
					   and keeps the address bar clean. When leaving Lusion from its
					   custom overview, land on the standard overview instead so the
					   new theme does not render Lusion-only dashboard markup. */
					try {
						var action = window.location.href.split('#')[0];
						var curPath = '';
						try { curPath = new URL(action).pathname; } catch (err) {}
						var isLusionHome = /\/admin\/lusion\/overview\/?$/.test(curPath);
						var targetIsLusion = /\/luci-static\/lusion\/?$/.test(path);
						if (isLusionHome && !targetIsLusion) {
							var scriptname = (window.L && window.L.env && window.L.env.scriptname) || '/cgi-bin/luci';
							action = scriptname.replace(/\/$/, '') + '/admin/status/overview';
						}
						var form = document.createElement('form');
						form.method = 'post';
						form.action = action;
						form.style.display = 'none';
						var token = document.createElement('input');
						token.type = 'hidden';
						token.name = '_lusion_theme_refresh';
						token.value = String(Date.now());
						form.appendChild(token);
						document.body.appendChild(form);
						form.submit();
					} catch (e) {
						window.location.reload();
					}
				})
				.catch(function () {
					wrap.classList.remove('switching');
					btn.disabled = false;
				});
		});

		document.addEventListener('click', function (ev) {
			if (!wrap.contains(ev.target))
				setOpen(false);
		});
		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape')
				setOpen(false);
		});

		/* resolve the proper display name for the current theme once on load */
		callUciGet('luci', 'main').then(function (main) {
			return callUciGet('luci', 'themes').then(function (raw) {
				var cur = Object.keys(raw || {}).filter(function (k) {
					return k.charAt(0) !== '.' && raw[k] === (main && main.mediaurlbase);
				})[0];
				if (cur && nameEl) {
					nameEl.textContent = cur;
					btn.setAttribute('data-current', cur);
					btn.setAttribute('title', '当前主题：' + cur + '，点击切换');
					btn.setAttribute('aria-label', '当前主题：' + cur + '，点击切换');
				}
			});
		}).catch(function () {});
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