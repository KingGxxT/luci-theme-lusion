'use strict';
'require view';
'require poll';
'require rpc';
'require fs';
'require uci';

/*
 * Lusion — dashboard view (admin/lusion/overview)
 * Read-only: board info, interfaces, traffic (via /proc/net/dev), CPU
 * (/proc/stat), memory (/proc/meminfo), temperature (/sys/class/thermal),
 * conntrack, DHCP leases and the optional PON optical module.
 */

var callBoard = rpc.declare({ object: 'system', method: 'board', expect: { '': {} } });
var callInfo = rpc.declare({ object: 'system', method: 'info', expect: { '': {} } });
var callIfaces = rpc.declare({ object: 'network.interface', method: 'dump', expect: { 'interface': [] } });
var callDevices = rpc.declare({ object: 'network.device', method: 'status', expect: { '': {} } });
var callLeases = rpc.declare({ object: 'luci-rpc', method: 'getDHCPLeases', expect: { '': {} } });

var CARD_KEY = 'lusion-cards-collapsed';
var MAX_SAMPLES = 300;      /* 300 × 3 s = 15 minutes */
var POLL_SECONDS = 3;

var ICON = {
	down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14M6 12l6 6 6-6"/></svg>',
	up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V6M6 12l6-6 6 6"/></svg>',
	link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>',
	device: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
	wan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9z"/></svg>',
	lan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="9" rx="2"/><path d="M7 18v3M17 18v3M8 13.5h.01M12 13.5h.01M16 13.5h.01"/></svg>',
	clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
	traffic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M7 15l3.5-4 3 2.5L18 8"/></svg>',
	resources: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/></svg>',
	clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
	globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9z"/></svg>',
	pon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h9a4 4 0 0 1 0 8H4"/><path d="M16 4l4 4-4 4"/><circle cx="19" cy="18" r="1.6"/></svg>',
	ports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4M11 10v4M15 10v4"/></svg>',
	port: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M8 17v3M16 17v3M8 12h8"/></svg>',
	usb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v14M12 3l-2.5 2.5M12 3l2.5 2.5"/><circle cx="12" cy="19" r="2"/><path d="M12 13l-4-2.5M12 11l4-2.5"/></svg>',
	logo: '<svg viewBox="0 0 48 48"><defs><linearGradient id="lsg-hero" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b7cfa"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><rect width="48" height="48" rx="14" fill="url(#lsg-hero)"/><path d="M24 11 L37 33.5 H11 Z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="M24 11 V33.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".55"/></svg>'
};

/* ---------- formatting ---------- */

function esc(s) {
	return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
		return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
	});
}

function fmtRate(bps) {
	if (bps == null || isNaN(bps))
		return { v: '--', u: '' };
	var bits = bps * 8;
	if (bits >= 1e9) return { v: (bits / 1e9).toFixed(2), u: 'Gbps' };
	if (bits >= 1e6) return { v: (bits / 1e6).toFixed(1), u: 'Mbps' };
	if (bits >= 1e3) return { v: (bits / 1e3).toFixed(0), u: 'Kbps' };
	return { v: bits.toFixed(0), u: 'bps' };
}

function fmtBytes(n) {
	if (n == null || isNaN(n)) return '--';
	var u = [ 'B', 'KB', 'MB', 'GB', 'TB' ], i = 0;
	n = Number(n);
	while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
	return (i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i];
}

function fmtUptime(sec) {
	if (sec == null || isNaN(sec)) return '--';
	sec = Math.floor(sec);
	var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
	if (d > 0) return d + ' 天 ' + h + ' 小时';
	if (h > 0) return h + ' 小时 ' + m + ' 分';
	return Math.max(1, m) + ' 分钟';
}

function fmtTime(ts) {
	var d = new Date(ts);
	var p = function (n) { return (n < 10 ? '0' : '') + n; };
	return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

/* ---------- parsers ---------- */

function parseProcNetDev(text) {
	var out = {};
	if (!text) return out;
	text.split('\n').slice(2).forEach(function (line) {
		var m = line.match(/^\s*([^:]+):\s*(.*)$/);
		if (!m) return;
		var f = m[2].trim().split(/\s+/).map(Number);
		out[m[1].trim()] = { rx: f[0] || 0, tx: f[8] || 0 };
	});
	return out;
}

function parseMeminfo(text) {
	if (!text) return null;
	var v = {};
	text.split('\n').forEach(function (l) {
		var m = l.match(/^(\w+):\s+(\d+)/);
		if (m) v[m[1]] = Number(m[2]) * 1024;
	});
	if (!v.MemTotal) return null;
	var cache = (v.Buffers || 0) + (v.Cached || 0) + (v.SReclaimable || 0);
	var free = v.MemFree || 0;
	var used = Math.max(0, v.MemTotal - free - cache);
	return { total: v.MemTotal, used: used, cache: cache, free: free };
}

function parseCpu(text) {
	if (!text) return null;
	var m = text.match(/^cpu\s+(.+)$/m);
	if (!m) return null;
	var f = m[1].trim().split(/\s+/).map(Number);
	var idle = (f[3] || 0) + (f[4] || 0);
	var total = f.reduce(function (a, b) { return a + (b || 0); }, 0);
	if (!total) return null;
	return { idle: idle, total: total };
}

function readText(path) {
	return fs.read(path).catch(function () { return null; });
}

function readTemps() {
	var paths = [];
	for (var i = 0; i < 5; i++)
		paths.push('/sys/class/thermal/thermal_zone' + i + '/temp');
	return Promise.all(paths.map(readText)).then(function (vals) {
		for (var j = 0; j < vals.length; j++) {
			if (vals[j] == null) continue;
			var t = parseInt(String(vals[j]).trim(), 10);
			if (!isNaN(t) && t > -40000 && t < 150000)
				return t / 1000;
		}
		return null;
	});
}

function parsePon(res) {
	if (!res || res.code !== 0 || !res.stdout) return null;
	var s = String(res.stdout).trim();
	var start = s.indexOf('{'), end = s.lastIndexOf('}');
	if (start < 0 || end <= start) return null;
	try {
		var obj = JSON.parse(s.slice(start, end + 1));
		if (!obj || obj.present !== true) return null;
		return obj;
	} catch (e) { return null; }
}

/* ---------- chart ---------- */

function niceMax(v) {
	if (!(v > 0)) return 1024;
	var exp = Math.pow(10, Math.floor(Math.log10(v)));
	var n = v / exp;
	var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
	return step * exp;
}

function smoothPath(pts) {
	if (!pts.length) return '';
	var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
	for (var i = 1; i < pts.length - 1; i++) {
		var mx = (pts[i][0] + pts[i + 1][0]) / 2;
		var my = (pts[i][1] + pts[i + 1][1]) / 2;
		d += ' Q' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1);
	}
	var last = pts[pts.length - 1];
	d += ' L' + last[0].toFixed(1) + ' ' + last[1].toFixed(1);
	return d;
}

function renderChart(samples) {
	var W = 640, H = 196, PAD = 6;
	var peak = 0;
	samples.forEach(function (s) { peak = Math.max(peak, s.rx, s.tx); });
	/* round the axis in bits/s so labels stay nice (1 / 2 / 5 Mbps ...) */
	var max = niceMax(Math.max(peak * 8 * 1.15, 8192)) / 8;
	var n = samples.length;
	var slot = W / (MAX_SAMPLES - 1);

	function pts(key) {
		var out = [];
		for (var i = 0; i < n; i++) {
			var x = W - (n - 1 - i) * slot;
			var y = H - PAD - (Math.min(samples[i][key], max) / max) * (H - PAD * 2);
			out.push([ x, y ]);
		}
		return out;
	}

	var rx = pts('rx'), tx = pts('tx');
	var rxLine = smoothPath(rx), txLine = smoothPath(tx);
	var rxArea = rx.length ? (rxLine + ' L' + rx[rx.length - 1][0].toFixed(1) + ' ' + H + ' L' + rx[0][0].toFixed(1) + ' ' + H + ' Z') : '';
	var txArea = tx.length ? (txLine + ' L' + tx[tx.length - 1][0].toFixed(1) + ' ' + H + ' L' + tx[0][0].toFixed(1) + ' ' + H + ' Z') : '';

	var grid = '';
	for (var g = 0; g <= 4; g++) {
		var gy = PAD + (H - PAD * 2) * g / 4;
		grid += '<line class="ls-grid-line" x1="0" y1="' + gy.toFixed(1) + '" x2="' + W + '" y2="' + gy.toFixed(1) + '"' + (g === 4 ? ' stroke-opacity="0"' : '') + '/>';
	}

	var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
		'<defs>' +
		'<linearGradient id="ls-area-rx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5a524" stop-opacity=".34"/><stop offset="1" stop-color="#f5a524" stop-opacity="0"/></linearGradient>' +
		'<linearGradient id="ls-area-tx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee" stop-opacity=".26"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient>' +
		'</defs>' + grid +
		(rxArea ? '<path d="' + rxArea + '" fill="url(#ls-area-rx)"/>' : '') +
		(txArea ? '<path d="' + txArea + '" fill="url(#ls-area-tx)"/>' : '') +
		(rxLine ? '<path d="' + rxLine + '" fill="none" stroke="#f5a524" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' : '') +
		(txLine ? '<path d="' + txLine + '" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' : '') +
		'</svg>';

	var yTopR = fmtRate(max), yMidR = fmtRate(max / 2);
	var yUnit = yTopR.u || '';
	var yTop = yTopR.v, yMid = yMidR.v;
	var labelsX = '';
	if (n > 0) {
		/* 15-minute window: ticks at -10 min, -5 min, now (spread evenly while few samples) */
		var i1 = n >= 20 ? Math.max(0, n - 201) : 0;
		var i2 = n >= 20 ? Math.max(0, n - 101) : Math.floor((n - 1) / 2);
		labelsX = '<span>' + fmtTime(samples[i1].t) + '</span><span>' + fmtTime(samples[i2].t) + '</span><span>' + fmtTime(samples[n - 1].t) + '</span>';
	} else {
		labelsX = '<span>--:--</span><span>--:--</span><span>--:--</span>';
	}

	return '<div class="ls-chart" data-unit="' + esc(yUnit) + '">' +
		'<div class="ls-axis-y"><span>' + yTop + '</span><span>' + yMid + '</span><span>0</span></div>' +
		'<div class="ls-chart-plot">' +
		svg +
		'<div class="ls-axis-x">' + labelsX + '</div>' +
		'</div></div>';
}

function ringSvg(pct, color, label, text) {
	var r = 34, c = 2 * Math.PI * r;
	var p = Math.max(0, Math.min(100, pct || 0));
	var dash = (p / 100 * c).toFixed(1);
	return '<div class="ls-ring">' +
		'<svg viewBox="0 0 84 84"><circle class="ls-ring-track" cx="42" cy="42" r="' + r + '"/>' +
		(p > 0.5 ? '<circle class="ls-ring-val" cx="42" cy="42" r="' + r + '" stroke="' + color + '" stroke-dasharray="' + dash + ' ' + c.toFixed(1) + '"/>' : '') +
		'</svg><div class="ls-ring-num">' + esc(text) + '</div><div class="ls-ring-label">' + esc(label) + '</div></div>';
}

/* ---------- state ---------- */

var state = {
	prevCpu: null,
	prevNet: null,
	prevPorts: null,
	d: null,
	portTipDev: null,
	portTipPinned: null,
	samples: [],
	pon: null,
	collapsed: (function () {
		try {
			var v = JSON.parse(localStorage.getItem(CARD_KEY) || '[]');
			return Array.isArray(v) ? v : [];
		} catch (e) { return []; }
	})()
};

/* ---------- data collection ---------- */

function pickMain(ifaces) {
	ifaces = ifaces || [];
	var wan = ifaces.filter(function (i) { return i.interface === 'wan' || i.interface === 'wan6'; })[0];
	if (wan && wan.up) return { main: wan, isWan: true };
	var def = ifaces.filter(function (i) { return i.defaultroute && i.up && i.interface !== 'loopback'; })[0];
	if (def) return { main: def, isWan: true };
	var lan = ifaces.filter(function (i) { return i.interface === 'lan'; })[0];
	if (lan) return { main: lan, isWan: false };
	var any = ifaces.filter(function (i) { return i.up && i.interface !== 'loopback'; })[0];
	return { main: any || null, isWan: false };
}

function firstAddr(iface, key) {
	if (!iface || !Array.isArray(iface[key]) || !iface[key].length) return '';
	var list = iface[key];
	if (/^ipv6-/.test(key)) {
		/* prefer global unicast; never show link-local fe80:: as "the" IPv6 address */
		for (var i = 0; i < list.length; i++) {
			var a = String(list[i].address || '');
			if (!/^fe80:/i.test(a))
				return a;
		}
		return '';
	}
	return list[0].address || '';
}

/* rx/tx byte counters of a netdev, taken from ubus network.device status
 * (same source Carbon uses) with /proc/net/dev as a fallback. */
function devCounter(devices, net, dev) {
	var d = (devices && dev && devices[dev]) || null;
	if (d && d.statistics && d.statistics.rx_bytes != null)
		return { rx: Number(d.statistics.rx_bytes) || 0, tx: Number(d.statistics.tx_bytes) || 0 };
	if (net && dev && net[dev])
		return net[dev];
	return null;
}

function collect() {
	return Promise.all([
		callBoard().catch(function () { return null; }),
		callInfo().catch(function () { return null; }),
		callIfaces().catch(function () { return null; }),
		callDevices().catch(function () { return null; }),
		callLeases().catch(function () { return null; }),
		readText('/proc/stat'),
		readText('/proc/meminfo'),
		readText('/proc/net/dev'),
		readText('/proc/sys/net/netfilter/nf_conntrack_count'),
		readText('/proc/sys/net/netfilter/nf_conntrack_max'),
		readTemps(),
		fs.exec('/usr/libexec/lusion-pon').catch(function () { return null; })
	]).then(function (r) {
		var now = Date.now();
		var d = {
			board: r[0] || {},
			info: r[1] || {},
			ifaces: Array.isArray(r[2]) ? r[2] : ((r[2] && r[2].interface) || []),
			devices: r[3] || {},
			leases: ((r[4] && r[4].dhcp_leases) || []).filter(Boolean),
			mem: parseMeminfo(r[6]),
			net: parseProcNetDev(r[7]),
			conn: r[8] != null ? parseInt(r[8], 10) : null,
			connMax: r[9] != null ? parseInt(r[9], 10) : null,
			temp: r[10],
			pon: parsePon(r[11]),
			now: now
		};

		var cpu = parseCpu(r[5]);
		if (cpu && state.prevCpu) {
			var dt = cpu.total - state.prevCpu.total;
			var di = cpu.idle - state.prevCpu.idle;
			d.cpu = dt > 0 ? Math.max(0, Math.min(100, (1 - di / dt) * 100)) : null;
		} else {
			d.cpu = null;
		}
		if (cpu) state.prevCpu = cpu;

		var pick = pickMain(d.ifaces);
		d.main = pick.main;
		d.isWan = pick.isWan;
		d.up = !!(d.main && d.main.up);
		/* IPv6 on PPPoE/dhcp WAN usually lives in the companion wan6 interface (same l3_device),
		   not in the IPv4 'wan' interface picked above */
		if (d.main) {
			var mainDev = d.main.l3_device || d.main.device || '';
			var hasV6 = firstAddr(d.main, 'ipv6-address') !== '' || (Array.isArray(d.main['ipv6-prefix']) && d.main['ipv6-prefix'].length);
			if (!hasV6) {
				d.wan6 = d.ifaces.filter(function (i) {
					if (i === d.main) return false;
					if (i.interface === 'wan6') return true;
					var dev = i.l3_device || i.device || '';
					return !!dev && dev === mainDev && (firstAddr(i, 'ipv6-address') !== '' || (Array.isArray(i['ipv6-prefix']) && i['ipv6-prefix'].length));
				})[0] || null;
			}
		}

		var dev = (d.main && (d.main.l3_device || d.main.device)) || '';
		var cnt = devCounter(d.devices, d.net, dev);
		if (!cnt && d.main && d.main.device && d.main.device !== dev) {
			dev = d.main.device;
			cnt = devCounter(d.devices, d.net, dev);
		}
		d.dev = dev;

		if (cnt) {
			if (state.prevNet && state.prevNet.dev === dev) {
				var dtSec = (now - state.prevNet.t) / 1000;
				if (dtSec > 0) {
					d.rx = Math.max(0, (cnt.rx - state.prevNet.rx) / dtSec);
					d.tx = Math.max(0, (cnt.tx - state.prevNet.tx) / dtSec);
				}
			}
			state.prevNet = { dev: dev, rx: cnt.rx, tx: cnt.tx, t: now };
		}
		if (d.rx == null) { d.rx = null; d.tx = null; }

		/* per physical port rx/tx byte-rate sample for the port hover card */
		var prevPorts = state.prevPorts || {};
		var nextPorts = {};
		d.portRates = {};
		var allDevs = {};
		Object.keys(d.devices || {}).forEach(function (n) { allDevs[n] = 1; });
		Object.keys(d.net || {}).forEach(function (n) { allDevs[n] = 1; });
		Object.keys(allDevs).forEach(function (name) {
			var c = devCounter(d.devices, d.net, name);
			if (!c) return;
			var pp = prevPorts[name];
			if (pp) {
				var pdt = (now - pp.t) / 1000;
				if (pdt > 0)
					d.portRates[name] = {
						rx: Math.max(0, (c.rx - pp.rx) / pdt),
						tx: Math.max(0, (c.tx - pp.tx) / pdt)
					};
			}
			nextPorts[name] = { rx: c.rx, tx: c.tx, t: now };
		});
		state.prevPorts = nextPorts;
		state.d = d;

		state.pon = d.pon;

		if (d.rx != null || state.samples.length)
			state.samples.push({ t: now, rx: d.rx || 0, tx: d.tx || 0 });
		if (state.samples.length > MAX_SAMPLES)
			state.samples.splice(0, state.samples.length - MAX_SAMPLES);

		return d;
	});
}

/* ---------- rendering helpers ---------- */

function cardToggle(name) {
	var collapsed = state.collapsed.indexOf(name) >= 0;
	return '<button type="button" class="ls-card-toggle" data-card-toggle="' + name + '" aria-label="收起或展开" title="' + (collapsed ? '展开' : '收起') + '">' + (collapsed ? '+' : '−') + '</button>';
}

function cardOpen(name) {
	return state.collapsed.indexOf(name) < 0 ? '' : ' collapsed';
}

function heroHtml(d, homeIp) {
	var board = d.board || {};
	var title = board.hostname || 'OpenWrt';
	var fw = [ board.release && board.release.distribution, board.release && board.release.version ].filter(Boolean).join(' ') || 'OpenWrt';
	var model = board.model || '';
	var wanIp = firstAddr(d.main, 'ipv4-address') || '--';
	var statusPill = d.up
		? '<span class="ls-pill ok"><i class="ls-dot"></i>网络正常</span>'
		: '<span class="ls-pill err"><i class="ls-dot"></i>网络未连接</span>';

	return '<section class="ls-hero">' +
		'<div class="ls-hero-main">' +
		'<span class="ls-hero-logo">' + ICON.logo + '</span>' +
		'<div style="min-width:0">' +
		'<h1 title="' + esc(title + (model ? ' · ' + model : '')) + '">' + esc(title) + '</h1>' +
		'<div class="ls-hero-sub">' + esc(fw + (model ? ' · ' + model : '') + ' · LuCI') + '</div>' +
		'</div></div>' +
		'<div class="ls-hero-meta">' +
		statusPill +
		'<div class="ls-hero-item" title="WAN IPv4"><span class="ls-ico">' + ICON.wan + '</span><div><div class="ls-hero-k">WAN</div><div class="ls-hero-v">' + esc(wanIp) + '</div></div></div>' +
		'<div class="ls-hero-item" title="LAN IPv4"><span class="ls-ico">' + ICON.lan + '</span><div><div class="ls-hero-k">LAN</div><div class="ls-hero-v">' + esc(homeIp || '--') + '</div></div></div>' +
		'<div class="ls-hero-item" title="运行时间"><span class="ls-ico">' + ICON.clock + '</span><div><div class="ls-hero-k">运行</div><div class="ls-hero-v">' + esc(fmtUptime(d.info && d.info.uptime)) + '</div></div></div>' +
		'</div></section>';
}

function kpiHtml(d) {
	var rx = fmtRate(d.rx), tx = fmtRate(d.tx);
	var connPct = (d.conn != null && d.connMax) ? Math.min(100, d.conn / d.connMax * 100) : 0;
	var devLabel = d.isWan ? 'WAN 实际接收速率' : '上联接口实际接收速率';
	return '<section class="ls-kpis">' +
		'<div class="ls-kpi"><div class="ls-kpi-head"><span class="ls-ico down">' + ICON.down + '</span>下载速率</div>' +
		'<div class="ls-kpi-val down" id="ls-kpi-rx">' + rx.v + ' <small>' + rx.u + '</small></div><div class="ls-kpi-sub">' + devLabel + (d.dev ? ' · ' + esc(d.dev) : '') + '</div></div>' +
		'<div class="ls-kpi"><div class="ls-kpi-head"><span class="ls-ico up">' + ICON.up + '</span>上传速率</div>' +
		'<div class="ls-kpi-val up" id="ls-kpi-tx">' + tx.v + ' <small>' + tx.u + '</small></div><div class="ls-kpi-sub">' + (d.isWan ? 'WAN 实际发送速率' : '上联接口实际发送速率') + (d.dev ? ' · ' + esc(d.dev) : '') + '</div></div>' +
		'<div class="ls-kpi"><div class="ls-kpi-head"><span class="ls-ico">' + ICON.link + '</span>连接数</div>' +
		'<div class="ls-kpi-val" id="ls-kpi-conn">' + (d.conn != null ? d.conn : '--') + ' <small>/ ' + (d.connMax != null ? d.connMax : '--') + '</small></div>' +
		'<div class="ls-meter"><i id="ls-kpi-connbar" style="width:' + connPct.toFixed(1) + '%"></i></div></div>' +
		'<div class="ls-kpi"><div class="ls-kpi-head"><span class="ls-ico">' + ICON.device + '</span>在线终端</div>' +
		'<div class="ls-kpi-val" id="ls-kpi-leases">' + d.leases.length + ' <small>台</small></div><div class="ls-kpi-pill"><span class="ls-pill ok"><i class="ls-dot"></i>DHCP 租约</span></div></div>' +
		'</section>';
}

function resourcesBody(d) {
	var cpu = d.cpu != null ? d.cpu : null;
	var memPct = d.mem ? d.mem.used / d.mem.total * 100 : null;
	var temp = d.temp != null ? d.temp : null;
	var tempColor = temp != null && temp >= 70 ? '#ef4444' : '#22c55e';
	var html = '<div class="ls-rings">' +
		ringSvg(cpu || 0, '#5b7cfa', 'CPU', cpu != null ? cpu.toFixed(0) + '%' : '--') +
		ringSvg(memPct || 0, '#f5a524', '内存', memPct != null ? memPct.toFixed(0) + '%' : '--') +
		ringSvg(temp != null ? Math.min(100, temp) : 0, tempColor, '温度', temp != null ? temp.toFixed(0) + '°C' : '--') +
		'</div>';

	if (d.mem) {
		var usedP = d.mem.used / d.mem.total * 100;
		var cacheP = d.mem.cache / d.mem.total * 100;
		var freeP = Math.max(0, 100 - usedP - cacheP);
		html += '<div class="ls-membar"><i class="m-used" style="width:' + usedP.toFixed(1) + '%"></i><i class="m-cache" style="width:' + cacheP.toFixed(1) + '%"></i><i class="m-free" style="width:' + freeP.toFixed(1) + '%"></i></div>' +
			'<div class="ls-meminfo">' +
			'<span class="mi used"><i></i>已用 ' + fmtBytes(d.mem.used) + '</span>' +
			'<span class="mi cache"><i></i>缓存 ' + fmtBytes(d.mem.cache) + '</span>' +
			'<span class="mi free"><i></i>空闲 ' + fmtBytes(d.mem.free) + '</span>' +
			'</div>';
	}

	var load = (d.info && Array.isArray(d.info.load)) ? d.info.load : null;
	html += '<div class="ls-loadline"><span>系统负载</span><span>' + (load ? load.slice(0, 3).map(function (n) {
			n = Number(n);
			/* ubus system.info reports loadavg as uint32 fixed-point (x 65536) */
			if (n > 1000) n = n / 65536;
			return n.toFixed(2);
		}).join(' · ') : '--') + '</span></div>';
	return html;
}


/* ---------- online host device icons (firmware OUI database + type hints) ---------- */

var HOST_SVG = {
	computer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="4" width="14" height="11" rx="1.5"/><path d="M8.5 15v4m-4 0h8M2 12h13"/><rect x="18" y="3" width="4.5" height="17" rx="1"/><path d="M19.7 6h1.1m-1.1 3h1.1m-.55 7.5h.01"/></svg>',
	phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="1.5" width="12" height="21" rx="2.5"/><path d="M10 4h4m-3 15.5h2"/></svg>',
	tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M8 20h8M12 16.5V20"/></svg>',
	camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="19" height="12" rx="2.5"/><path d="M8 7l1.5-2.5h5L16 7"/><circle cx="12" cy="13" r="3.4"/></svg>',
	speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><circle cx="12" cy="14" r="3.4"/><circle cx="12" cy="7" r="1.1"/></svg>',
	printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8" rx="2"/><rect x="7" y="13" width="10" height="7.5" rx="1"/></svg>',
	console: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="19" height="10" rx="4"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".9" fill="currentColor" stroke="none"/><circle cx="18" cy="13" r=".9" fill="currentColor" stroke="none"/></svg>',
	nas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16"/><circle cx="7.5" cy="6" r=".8" fill="currentColor" stroke="none"/><circle cx="7.5" cy="12" r=".8" fill="currentColor" stroke="none"/><circle cx="7.5" cy="18" r=".8" fill="currentColor" stroke="none"/></svg>',
	iot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="3"/><circle cx="12" cy="12" r="2.5"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>',
	router: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="12.5" width="18" height="6.5" rx="2"/><path d="M7 12.5V8M17 12.5V8M4.5 7.5l2-2M19.5 7.5l-2-2"/><circle cx="7.5" cy="15.8" r=".8" fill="currentColor" stroke="none"/><circle cx="10.5" cy="15.8" r=".8" fill="currentColor" stroke="none"/></svg>'
};

var HOST_SVG_TITLE = {
	computer: '电脑', phone: '手机', tv: '电视 / 投影', camera: '摄像头',
	speaker: '智能音箱', printer: '打印机', console: '游戏主机',
	nas: 'NAS 存储', iot: '智能设备', router: '路由器 / AP'
};

var hostIconCache = {};
var ouiLoader = null;

function loadOui() {
	if (ouiLoader)
		return ouiLoader;
	var p = new Promise(function (resolve) {
		if (window.luciOUI)
			return resolve(window.luciOUI);
		var sc = document.createElement('script');
		sc.src = L.resource('oui/oui.js') + '?v=11';
		sc.onload = function () { resolve(window.luciOUI || null); };
		sc.onerror = function () { resolve(null); };
		document.head.appendChild(sc);
	});
	ouiLoader = p.then(function (oui) {
		if (!oui)
			return null;
		return uci.load('oui').catch(function () {}).then(function () {
			try {
				if (oui.setDevices)
					oui.setDevices(uci.sections('oui', 'device'));
			} catch (e) {}
			return oui;
		});
	});
	return ouiLoader;
}

function hostKindFromName(name) {
	var h = String(name || '').toLowerCase();
	if (!h) return '';
	if (/(camera|ipcam|doorbell|webcam|esp32[-_]?cam|摄像)/.test(h)) return 'camera';
	if (/(soundbox|speaker|homepod|alexa|echo[-_]|soundbar|音箱)/.test(h)) return 'speaker';
	if (/(\btv\b|television|bravia|webos|mitv|projector|投影|机顶盒|电视)/.test(h) || /(^|[-_])(tv|tcl)([-_0-9]|$)/.test(h)) return 'tv';
	if (/(printer|epson|brother|\bprint)/.test(h)) return 'printer';
	if (/(playstation|\bps[45]\b|xbox|nintendo|controller)/.test(h)) return 'console';
	if (/(fnos|synology|qnap|truenas|openmediavault|\bnas\b)/.test(h)) return 'nas';
	if (/(iphone|ipad|ipod|android|oppo|vivo|oneplus|realme|meizu|pixel|galaxy|honor|huawei|redmi|find[-_]?x|mobile|phone)/.test(h)) return 'phone';
	if (/(macbook|imac|thinkpad|desktop|laptop|notebook|workstation|windows|win[-_]|pc[-_])/.test(h)) return 'computer';
	if (/(mesh|router|repeater|access[-_]?point|openwrt)/.test(h)) return 'router';
	if (/(esp_|esp32|esp8266|tuya|smart|sensor|plug|bulb|light|switch|waterpur|purifier|vacuum|robot|mijia|miot|gateway)/.test(h)) return 'iot';
	return '';
}

function isLocalMac(mac) {
	var n = String(mac || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
	if (n.length < 12) return false;
	return (parseInt(n.slice(0, 2), 16) & 2) !== 0;
}

function localIcon(kind) {
	var k = HOST_SVG[kind] ? kind : 'computer';
	return {
		html: '<span class="ls-host-svg">' + HOST_SVG[k] + '</span>',
		title: HOST_SVG_TITLE[k] || ''
	};
}

function remoteIcon(res) {
	return {
		html: '<img class="ls-host-img" src="' + esc(res.src) + '" alt="" draggable="false">',
		title: res.title || res.slug || ''
	};
}

function pickHostIcon(res, mac, hostname) {
	var kind = hostKindFromName(hostname);
	var slug = res && res.slug;
	var brand = !!(res && res.src && slug && [ 'computer', 'phone', 'fnos', 'router' ].indexOf(slug) < 0);

	/* clearly identifiable device categories win over generic/brand icons */
	if ([ 'camera', 'speaker', 'tv', 'printer', 'console', 'nas' ].indexOf(kind) >= 0)
		return localIcon(kind);
	if (brand)
		return remoteIcon(res);
	if (kind)
		return localIcon(kind);
	if (slug === 'fnos')
		return { html: '<img class="ls-host-img" src="' + esc(res.src) + '" alt="" draggable="false">', title: 'fnOS' };
	if (isLocalMac(mac) || slug === 'phone')
		return localIcon('phone');
	return localIcon('computer');
}

function avatarIconMarkup(ic) {
	return ic ? ic.html : '';
}

function applyHostIcon(el, ic) {
	el.classList.add('has-oui');
	el.innerHTML = ic.html;
	el.title = ic.title || '';
	var img = el.querySelector('img');
	if (img) {
		img.addEventListener('error', function () {
			var mac = (el.getAttribute('data-mac') || '').toUpperCase();
			delete hostIconCache[mac];
			applyHostIcon(el, localIcon('computer'));
		});
	}
}

function resolveClientIcons(scope) {
	var nodes = (scope || document).querySelectorAll('.ls-avatar[data-mac]:not([data-icon-done])');
	if (!nodes.length)
		return;
	loadOui().then(function (oui) {
		nodes.forEach(function (el) {
			if (el.getAttribute('data-icon-done'))
				return;
			el.setAttribute('data-icon-done', '1');
			var mac = el.getAttribute('data-mac') || '';
			var name = el.getAttribute('data-hostname') || '';
			var key = mac.toUpperCase();
			var done = function (res) {
				var ic = pickHostIcon(res, mac, name);
				hostIconCache[key] = ic;
				document.querySelectorAll('.ls-avatar[data-mac="' + mac.replace(/"/g, '') + '"]').forEach(function (n) {
					applyHostIcon(n, ic);
				});
			};
			if (oui && oui.resolve) {
				oui.resolve(mac, {}).then(done, function () { done(null); });
			} else {
				done(null);
			}
		});
	});
}

function clientsBody(d) {
	var rows = d.leases.slice(0, 6);
	if (!rows.length)
		return '<div class="ls-empty">暂无 DHCP 租约</div>';

	return '<div class="ls-rows">' + rows.map(function (l, idx) {
		var ip = l.ipaddr || l.ip || '';
		var mac = l.macaddr || l.mac || '';
		var name = l.hostname || '未知设备';
		var letter = String(name).replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, '').charAt(0) || '?';
		var exp = '永久租约';
		if (l.expires != null && Number(l.expires) > 0) {
			var left = Number(l.expires);
			exp = left >= 3600 ? Math.floor(left / 3600) + ' 小时后到期' : Math.max(1, Math.floor(left / 60)) + ' 分钟后到期';
		}
		var ic = hostIconCache[String(mac).toUpperCase()];
		return '<div class="ls-row">' +
			'<span class="ls-avatar a' + (idx % 5 + 1) + (ic ? ' has-oui' : '') + '" data-mac="' + esc(mac) + '" data-hostname="' + esc(l.hostname || '') + '"' + (ic ? ' data-icon-done="1" title="' + esc(ic.title || '') + '"' : '') + '>' +
			(ic ? avatarIconMarkup(ic) : '<span class="ls-avatar-letter">' + esc(letter) + '</span>') + '</span>' +
			'<div class="ls-row-main"><div class="ls-row-title">' + esc(name) + '</div><div class="ls-row-sub">' + esc(ip || '--') + ' · ' + esc(mac || '--') + '</div></div>' +
			'<div class="ls-row-side"><strong>' + esc(ip || '—') + '</strong>' + esc(exp) + '</div></div>';
	}).join('') + '</div>';
}

function kvRow(k, v, mono, copy) {
	return '<div class="ls-kv"><span class="k">' + esc(k) + '</span><span class="v' + (mono ? ' mono' : '') + (copy ? ' ls-copy' : '') + '"' + (copy ? ' data-copy="' + esc(v) + '" title="点击复制"' : '') + '>' + esc(v || '--') + '</span></div>';
}

function wanInfoBody(d) {
	var m = d.main || {};
	var proto = m.proto ? String(m.proto).toUpperCase() : '--';
	var gw = '';
	if (Array.isArray(m.route)) {
		var def = m.route.filter(function (r) { return r.target === '0.0.0.0' && r.mask === 0; })[0];
		if (def) gw = def.nexthop || '';
	}
	if (!gw) gw = (m['ipv4-address'] && m['ipv4-address'][0] && m['ipv4-address'][0].gateway) || '';
	var dns = Array.isArray(m['dns-server']) ? m['dns-server'].join(' / ') : '';
	var v6src = d.wan6 || {};
	var v6 = firstAddr(m, 'ipv6-address') || firstAddr(v6src, 'ipv6-address');
	var pfxList = (Array.isArray(m['ipv6-prefix']) && m['ipv6-prefix'].length) ? m['ipv6-prefix'] : (Array.isArray(v6src['ipv6-prefix']) ? v6src['ipv6-prefix'] : []);
	var pfx = '';
	if (pfxList[0]) {
		var plen = pfxList[0].plen != null ? pfxList[0].plen : pfxList[0].mask;
		pfx = pfxList[0].address + (plen != null ? ' / ' + plen : '');
	}

	return '<div class="ls-rows">' +
		'<div class="ls-kv"><span class="k">' + (d.isWan ? 'WAN 协议' : '上联协议') + '</span><span class="v"><span class="ls-pill ' + (d.up ? 'ok' : 'err') + '"><i class="ls-dot"></i>' + esc(proto) + '</span></span></div>' +
		kvRow('IPv4 地址', firstAddr(m, 'ipv4-address'), true, true) +
		kvRow('默认网关', gw, true, !!gw) +
		kvRow('DNS 服务器', dns, true, !!dns) +
		kvRow('IPv6 地址', v6, true, !!v6) +
		(kvRow('IPv6 前缀', pfx, true, !!pfx)) +
		'</div>';
}

function ponBody(p) {
	if (!p) return '';
	var rx = p.rx != null ? Number(p.rx) : null;
	var tx = p.tx != null ? Number(p.tx) : null;
	var loss = (rx != null && tx != null) ? tx - rx : null;
	var rxCls = rx == null ? '' : (rx > -25 ? 'ok' : rx > -28 ? 'warn' : 'err');
	var fmtN = function (v, unit, d) { return v == null || isNaN(v) ? '--' : Number(v).toFixed(d) + ' ' + unit; };
	var stateTxt = p.state || '已连接';
	var okState = /^(o5|o1|up|online|已注册|已连接)$/i.test(String(stateTxt));

	var bars = '';
	var level = rx == null ? 0 : (rx >= -20 ? 5 : rx >= -23 ? 4 : rx >= -26 ? 3 : rx >= -28 ? 2 : 1);
	for (var i = 0; i < 5; i++)
		bars += '<i class="' + (i < level ? 'on' : '') + '"></i>';

	return '<div class="ls-card-head">' +
		'<div class="ls-card-title"><span class="ls-ico">' + ICON.pon + '</span>PON 光模块' +
		'<span class="ls-pill ' + (okState ? 'ok' : 'warn') + '" style="margin-left:4px"><i class="ls-dot"></i>' + esc(stateTxt) + '</span></div>' +
		'<div class="ls-card-tools">' + (p.mode ? '<span class="ls-pill info">' + esc(p.mode) + '</span>' : '') + cardToggle('pon') + '</div>' +
		'</div>' +
		'<div class="ls-card-body">' +
		'<div class="ls-pon-grid">' +
		'<div class="ls-metric"><div class="k">收光功率</div><div class="v ' + rxCls + '">' + fmtN(rx, 'dBm', 1) + '</div></div>' +
		'<div class="ls-metric"><div class="k">发光功率</div><div class="v">' + fmtN(tx, 'dBm', 1) + '</div></div>' +
		'<div class="ls-metric"><div class="k">光衰</div><div class="v">' + fmtN(loss, 'dB', 1) + '</div></div>' +
		'<div class="ls-metric"><div class="k">模块温度</div><div class="v">' + fmtN(p.temp, '°C', 0) + '</div></div>' +
		'<div class="ls-metric"><div class="k">模块电压</div><div class="v">' + fmtN(p.voltage, 'V', 1) + '</div></div>' +
		'</div>' +
		'<div class="ls-pon-foot"><span class="ls-pon-hint">' + esc([p.vendor, p.model].filter(Boolean).join(' ') || '光模块') + '</span><span class="ls-signal" title="光信号强度">' + bars + '</span></div>' +
		'</div>';
}

function portLabel(n) {
	if (/^pon$/i.test(n)) return 'PON';
	var m = String(n).match(/^lan(\d+)$/i);
	if (m) return 'LAN' + m[1];
	if (/^usb/i.test(n)) return String(n).toUpperCase().replace(/^USB[_-]?/, 'USB ');
	return String(n).toUpperCase();
}

function portIcon(n) {
	if (/^pon/i.test(n)) return ICON.pon;
	if (/^usb/i.test(n)) return ICON.usb;
	return ICON.port;
}

function portIsUp(n, d) {
	if (/^pon/i.test(n)) return true;
	var di = d && d.devices && d.devices[n];
	return !!(di && di.up && di.carrier !== false);
}

function parseLinkSpeed(s) {
	var m = String(s == null ? '' : s).match(/^(\d+)([FH])?/i);
	if (!m) return null;
	var n = Number(m[1]);
	var speed = n >= 10000 ? (n / 1000) + ' Gbps' : n + ' Mbps';
	var duplex = m[2] === 'F' ? '全双工' : m[2] === 'H' ? '半双工' : '';
	return { speed: speed, duplex: duplex };
}

function ifacesForPort(dev, d) {
	var out = [], seen = {};
	function add(i) {
		if (!i || !i.interface || seen[i.interface] || i.interface === 'loopback') return;
		seen[i.interface] = 1;
		out.push(i);
	}
	(d.ifaces || []).forEach(function (i) {
		if (!i || i.interface === 'loopback') return;
		var idev = i.device || '', l3 = i.l3_device || '';
		var hit = idev === dev || l3 === dev || (idev && idev.split('.')[0] === dev);
		if (!hit) {
			var br = d.devices && d.devices[idev];
			if (br && Array.isArray(br['bridge-members']) && br['bridge-members'].indexOf(dev) >= 0)
				hit = true;
		}
		if (hit) add(i);
	});
	/* WAN / WAN6 companions: IPv4 lives on wan, global IPv6 on wan6 */
	if (out.some(function (i) { return i.interface === 'wan' || i.interface === 'wan6'; })) {
		(d.ifaces || []).forEach(function (i) {
			if (i && (i.interface === 'wan' || i.interface === 'wan6')) add(i);
		});
	}
	return out;
}

function portIps(ifs) {
	var ips = [], seen = {};
	ifs.forEach(function (i) {
		(Array.isArray(i['ipv4-address']) ? i['ipv4-address'] : []).forEach(function (a) {
			if (a && a.address && !seen[a.address]) { seen[a.address] = 1; ips.push(a.address); }
		});
		(Array.isArray(i['ipv6-address']) ? i['ipv6-address'] : []).forEach(function (a) {
			var v = a && a.address ? String(a.address) : '';
			if (v && !/^fe80:/i.test(v) && v !== '::' && !seen[v]) { seen[v] = 1; ips.push(v); }
		});
	});
	return ips;
}

function portTooltipHtml(dev, d) {
	var di = (d.devices && d.devices[dev]) || {};
	var isPon = /^pon/i.test(dev);
	var up = portIsUp(dev, d);
	var label = portLabel(dev);
	var stateTxt = (isPon && d.pon && d.pon.state) ? d.pon.state : (up ? '已连接' : '未连接');
	var link = parseLinkSpeed(di.speed);
	var speedTxt = link ? (link.speed + (link.duplex ? ' · ' + link.duplex : '')) : (isPon ? ((d.pon && d.pon.mode) || 'PON 光口') : '—');

	if (di.duplex && !link) {
		var dx = /full/i.test(di.duplex) ? '全双工' : /half/i.test(di.duplex) ? '半双工' : String(di.duplex);
		speedTxt += ' · ' + dx;
	}

	var ifs = ifacesForPort(dev, d);
	var ifTxt = ifs.length ? ifs.map(function (i) { return i.interface + (i.proto ? ' (' + i.proto + ')' : ''); }).join(' / ') : '—';
	var ips = portIps(ifs);
	var ipTxt = ips.length ? ips.map(esc).join('<br>') : '—';
	var rates = (d.portRates && d.portRates[dev]) || null;
	var rx = fmtRate(rates ? rates.rx : null);
	var tx = fmtRate(rates ? rates.tx : null);
	var st = di.statistics || {};
	var totalTxt = (st.rx_bytes != null || st.tx_bytes != null)
		? '累计接收 ' + fmtBytes(Number(st.rx_bytes) || 0) + ' · 累计发送 ' + fmtBytes(Number(st.tx_bytes) || 0)
		: '';

	return '<div class="ls-port-tip-head">' +
			'<div class="ls-port-tip-title"><span class="ls-ico">' + portIcon(dev) + '</span>' +
			'<div><strong>' + esc(label) + '</strong><span class="dev">' + esc(dev) + '</span></div></div>' +
			'<span class="ls-pill ' + (up ? 'ok' : 'err') + '"><i class="ls-dot"></i>' + esc(stateTxt) + '</span>' +
		'</div>' +
		'<div class="ls-port-tip-grid">' +
			'<span class="k">协商速率</span><span class="v">' + esc(speedTxt) + '</span>' +
			'<span class="k">逻辑接口</span><span class="v">' + esc(ifTxt) + '</span>' +
			'<span class="k">IP 地址</span><span class="v mono">' + ipTxt + '</span>' +
			'<span class="k">MAC 地址</span><span class="v mono">' + esc(di.macaddr || '—') + '</span>' +
			(di.mtu ? '<span class="k">MTU</span><span class="v">' + esc(di.mtu) + '</span>' : '') +
		'</div>' +
		'<div class="ls-port-tip-rates">' +
			'<div class="ls-port-tip-rate down"><span class="k">' + ICON.down + '实时下载</span><strong>' + rx.v + ' <small>' + rx.u + '</small></strong></div>' +
			'<div class="ls-port-tip-rate up"><span class="k">' + ICON.up + '实时上传</span><strong>' + tx.v + ' <small>' + tx.u + '</small></strong></div>' +
		'</div>' +
		'<div class="ls-port-tip-foot"><span>' + (rates ? '实时速率每 3 秒刷新' : '速率采样中…') + '</span><span>' + esc(totalTxt) + '</span></div>';
}

function ensurePortTip() {
	var tip = document.getElementById('ls-port-tip');
	if (!tip) {
		tip = document.createElement('div');
		tip.id = 'ls-port-tip';
		tip.className = 'ls-port-tip';
		tip.setAttribute('role', 'tooltip');
		tip.hidden = true;
		document.body.appendChild(tip);
	}
	return tip;
}

function positionPortTip(anchor) {
	var tip = document.getElementById('ls-port-tip');
	if (!tip || tip.hidden || !anchor) return;
	var r = anchor.getBoundingClientRect();
	var tw = tip.offsetWidth, th = tip.offsetHeight;
	var vw = window.innerWidth, vh = window.innerHeight;
	var left = Math.round(Math.max(12, Math.min(vw - tw - 12, r.left + r.width / 2 - tw / 2)));
	var top = Math.round(r.top - th - 10);
	if (top < 8) {
		var below = Math.round(r.bottom + 10);
		top = (below + th <= vh - 8) ? below : Math.round(Math.max(8, vh - th - 8));
	}
	tip.style.left = left + 'px';
	tip.style.top = top + 'px';
}

function showPortTip(dev, anchor) {
	if (!state.d) return;
	var tip = ensurePortTip();
	state.portTipDev = dev;
	tip.innerHTML = portTooltipHtml(dev, state.d);
	tip.hidden = false;
	positionPortTip(anchor);
}

function hidePortTip() {
	state.portTipDev = null;
	state.portTipPinned = null;
	var tip = document.getElementById('ls-port-tip');
	if (tip) tip.hidden = true;
}

function refreshPortTip() {
	if (!state.portTipDev) return;
	var tip = document.getElementById('ls-port-tip');
	var anchor = document.querySelector('#ls-ports-body .ls-port[data-port="' + state.portTipDev + '"]');
	if (!tip || tip.hidden || !anchor) {
		if (!anchor) hidePortTip();
		return;
	}
	tip.innerHTML = portTooltipHtml(state.portTipDev, state.d);
	positionPortTip(anchor);
}

function portList(d) {
	var skip = /^(lo|ifb\d*|teql\d*|gre\d*|gretap\d*|sit\d*|ip6tnl\d*|tun\d*|tap\d*|wg\d*|docker\d*|veth.*|br-.*|bond.*|ppp\d*|pppoe.*|rmnet.*)$/i;
	var all = {};
	Object.keys(d.devices || {}).forEach(function (n) { all[n] = 1; });
	Object.keys(d.net || {}).forEach(function (n) { all[n] = 1; });
	var names = Object.keys(all).filter(function (n) {
		return !skip.test(n) && n.indexOf('.') < 0;          /* skip VLAN sub-interfaces like pon.41 */
	});
	// prefer names that look like physical / PON interfaces
	var phys = names.filter(function (n) { return /^(eth|lan|wan|en|sw|port|usb|pon|gpon|epon|xgs|sfp|ge|xe|mii|ra\d|mt\d|hnat)/i.test(n); });
	if (phys.length) names = phys;
	names.sort(function (a, b) {
		var ap = /^pon|^gpon|^epon|^xgs/i.test(a) ? 0 : 1, bp = /^pon|^gpon|^epon|^xgs/i.test(b) ? 0 : 1;
		if (ap !== bp) return ap - bp;
		return a.localeCompare(b, undefined, { numeric: true });
	});
	names = names.slice(0, 10);

	if (!names.length)
		return '<div class="ls-empty">未发现网络端口</div>';

	return '<div class="ls-ports">' + names.map(function (n) {
		var isPon = /^pon/i.test(n);
		var up = portIsUp(n, d);
		var label = portLabel(n);
		var stateTxt = up ? '已连接' : '未连接';
		if (isPon && d.pon && d.pon.state) stateTxt = d.pon.state;
		var ico = portIcon(n);
		return '<div class="ls-port' + (up ? ' up' : '') + '" data-port="' + esc(n) + '" tabindex="0" role="button" aria-label="' + esc(label) + ' 接口信息">' +
			'<span class="ls-port-ico">' + ico + '</span><span class="ls-port-name">' + esc(label) + '</span><span class="ls-port-state">' + esc(stateTxt) + '</span></div>';
	}).join('') + '</div>';
}

/* ---------- view ---------- */

return view.extend({
	load: function () {
		return Promise.all([
			uci.load('lusion').catch(function () {}),
			collect()
		]).then(function (r) { return r[1]; });
	},

	render: function (d) {
		var homeIp = window.location.hostname || '192.168.1.1';
		var root = document.createElement('div');
		root.className = 'ls-dash';
		root.id = 'ls-dash';

		root.innerHTML =
			heroHtml(d, homeIp) +
			kpiHtml(d) +
			'<div class="ls-grid">' +
				'<section class="ls-card ls-col-8' + cardOpen('traffic') + '" data-card="traffic">' +
					'<div class="ls-card-head">' +
						'<div class="ls-card-title"><span class="ls-ico">' + ICON.traffic + '</span>实时流量<span class="ls-unit" id="ls-traffic-unit"></span></div>' +
						'<div class="ls-card-tools"><span class="ls-legend"><span><i class="lg-down"></i>下载</span><span><i class="lg-up"></i>上传</span></span>' + cardToggle('traffic') + '</div>' +
					'</div>' +
					'<div class="ls-card-body" id="ls-traffic-body">' + renderChart(state.samples) + '</div>' +
				'</section>' +
				'<section class="ls-card ls-col-4' + cardOpen('resources') + '" data-card="resources">' +
					'<div class="ls-card-head">' +
						'<div class="ls-card-title"><span class="ls-ico">' + ICON.resources + '</span>系统资源</div>' +
						'<div class="ls-card-tools">' + cardToggle('resources') + '</div>' +
					'</div>' +
					'<div class="ls-card-body" id="ls-resources-body">' + resourcesBody(d) + '</div>' +
				'</section>' +
			'</div>' +
			'<div class="ls-grid">' +
				'<section class="ls-card ls-col-8' + cardOpen('clients') + '" data-card="clients">' +
					'<div class="ls-card-head">' +
						'<div class="ls-card-title"><span class="ls-ico">' + ICON.clients + '</span>客户端' +
						'<span class="ls-pill info" id="ls-client-count" style="margin-left:4px">' + d.leases.length + ' 台</span></div>' +
						'<div class="ls-card-tools">' + cardToggle('clients') + '</div>' +
					'</div>' +
					'<div class="ls-card-body" id="ls-clients-body">' + clientsBody(d) + '</div>' +
				'</section>' +
				'<section class="ls-card ls-col-4' + cardOpen('waninfo') + '" data-card="waninfo">' +
					'<div class="ls-card-head">' +
						'<div class="ls-card-title"><span class="ls-ico">' + ICON.globe + '</span>上网信息</div>' +
						'<div class="ls-card-tools">' + cardToggle('waninfo') + '</div>' +
					'</div>' +
					'<div class="ls-card-body" id="ls-wan-body">' + wanInfoBody(d) + '</div>' +
				'</section>' +
			'</div>' +
			'<section class="ls-card ls-col-12' + (d.pon ? '' : ' ls-hidden') + cardOpen('pon') + '" data-card="pon" id="ls-pon-card">' + ponBody(d.pon) + '</section>' +
			'<section class="ls-card ls-col-12' + cardOpen('ports') + '" data-card="ports">' +
				'<div class="ls-card-head">' +
					'<div class="ls-card-title"><span class="ls-ico">' + ICON.ports + '</span>物理接口</div>' +
					'<div class="ls-card-tools">' + cardToggle('ports') + '</div>' +
				'</div>' +
				'<div class="ls-card-body" id="ls-ports-body">' + portList(d) + '</div>' +
			'</section>';

		/* physical port hover / focus / tap info card */
		function portFromEvent(ev) {
			return (ev.target && ev.target.closest) ? ev.target.closest('.ls-port') : null;
		}
		root.addEventListener('mouseover', function (ev) {
			var p = portFromEvent(ev);
			if (!p) return;
			var dev = p.getAttribute('data-port');
			if (state.portTipPinned && state.portTipPinned !== dev) return;
			showPortTip(dev, p);
		});
		root.addEventListener('mouseout', function (ev) {
			var p = portFromEvent(ev);
			if (!p) return;
			if (ev.relatedTarget && p.contains(ev.relatedTarget)) return;
			if (state.portTipPinned) return;
			if (state.portTipDev === p.getAttribute('data-port')) hidePortTip();
		});
		root.addEventListener('focusin', function (ev) {
			var p = portFromEvent(ev);
			if (!p) return;
			var dev = p.getAttribute('data-port');
			if (state.portTipPinned && state.portTipPinned !== dev) return;
			showPortTip(dev, p);
		});
		root.addEventListener('focusout', function (ev) {
			var p = portFromEvent(ev);
			if (!p || state.portTipPinned) return;
			if (state.portTipDev === p.getAttribute('data-port')) hidePortTip();
		});
		root.addEventListener('click', function (ev) {
			var p = portFromEvent(ev);
			if (!p) return;
			var dev = p.getAttribute('data-port');
			if (state.portTipPinned === dev) {
				hidePortTip();
			} else {
				state.portTipPinned = dev;
				showPortTip(dev, p);
			}
		});
		document.addEventListener('click', function (ev) {
			if (!state.portTipPinned) return;
			if (ev.target && ev.target.closest && ev.target.closest('.ls-port')) return;
			hidePortTip();
		});
		window.addEventListener('resize', function () {
			if (state.portTipDev) {
				var a = document.querySelector('#ls-ports-body .ls-port[data-port="' + state.portTipDev + '"]');
				if (a) positionPortTip(a); else hidePortTip();
			}
		});
		window.addEventListener('scroll', function () {
			if (state.portTipDev) {
				var a = document.querySelector('#ls-ports-body .ls-port[data-port="' + state.portTipDev + '"]');
				if (a) positionPortTip(a); else hidePortTip();
			}
		}, true);

		/* collapse buttons */
		root.addEventListener('click', function (ev) {
			var btn = ev.target.closest ? ev.target.closest('[data-card-toggle]') : null;
			if (btn) {
				var name = btn.getAttribute('data-card-toggle');
				var card = btn.closest('.ls-card');
				var isClosed = card.classList.toggle('collapsed');
				btn.textContent = isClosed ? '+' : '−';
				btn.setAttribute('title', isClosed ? '展开' : '收起');
				state.collapsed = state.collapsed.filter(function (n) { return n !== name; });
				if (isClosed) state.collapsed.push(name);
				try { localStorage.setItem(CARD_KEY, JSON.stringify(state.collapsed)); } catch (e) {}
				return;
			}
			var cp = ev.target.closest ? ev.target.closest('.ls-copy') : null;
			if (cp && cp.getAttribute('data-copy') && navigator.clipboard) {
				navigator.clipboard.writeText(cp.getAttribute('data-copy')).then(function () {
					var old = cp.textContent;
					cp.textContent = '已复制';
					setTimeout(function () { cp.textContent = old; }, 900);
				}).catch(function () {});
			}
		});

		function syncTrafficUnit() {
			var chart = root.querySelector('#ls-traffic-body .ls-chart');
			var unitEl = root.querySelector('#ls-traffic-unit');
			if (chart && unitEl)
				unitEl.textContent = chart.getAttribute('data-unit') || '';
		}
		syncTrafficUnit();

		/* live updates */
		function update(next) {
			var $ = function (id) { return root.querySelector('#' + id); };
			var rx = fmtRate(next.rx), tx = fmtRate(next.tx);
			var el;

			if ((el = $('ls-kpi-rx'))) el.innerHTML = rx.v + ' <small>' + rx.u + '</small>';
			if ((el = $('ls-kpi-tx'))) el.innerHTML = tx.v + ' <small>' + tx.u + '</small>';
			if ((el = $('ls-kpi-conn'))) el.innerHTML = (next.conn != null ? next.conn : '--') + ' <small>/ ' + (next.connMax != null ? next.connMax : '--') + '</small>';
			if ((el = $('ls-kpi-connbar')) && next.conn != null && next.connMax) el.style.width = Math.min(100, next.conn / next.connMax * 100).toFixed(1) + '%';
			if ((el = $('ls-kpi-leases'))) el.innerHTML = next.leases.length + ' <small>台</small>';
			if ((el = $('ls-client-count'))) el.textContent = next.leases.length + ' 台';
			if ((el = $('ls-traffic-body'))) { el.innerHTML = renderChart(state.samples); syncTrafficUnit(); }
			if ((el = $('ls-resources-body'))) el.innerHTML = resourcesBody(next);
			if ((el = $('ls-clients-body'))) { el.innerHTML = clientsBody(next); resolveClientIcons(el); }
			if ((el = $('ls-wan-body'))) el.innerHTML = wanInfoBody(next);
			state.d = next;
			if ((el = $('ls-ports-body'))) { el.innerHTML = portList(next); refreshPortTip(); }

			var ponCard = $('ls-pon-card');
			if (ponCard) {
				if (next.pon) {
					ponCard.classList.remove('ls-hidden');
					ponCard.innerHTML = ponBody(next.pon);
				} else {
					ponCard.classList.add('ls-hidden');
					ponCard.innerHTML = '';
				}
			}
		}

		poll.add(function () {
			return collect().then(function (next) {
				update(next);
				if (next.board && next.board.hostname) {
					var hero = root.querySelector('.ls-hero');
					if (hero) {
						var tmp = document.createElement('div');
						tmp.innerHTML = heroHtml(next, homeIp);
						if (tmp.firstElementChild) hero.replaceWith(tmp.firstElementChild);
					}
				}
			}).catch(function () {});
		}, POLL_SECONDS);

		resolveClientIcons(root);
		return E('div', {}, [ root ]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});