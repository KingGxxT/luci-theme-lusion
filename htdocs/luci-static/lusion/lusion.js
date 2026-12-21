/*
 * Lusion — theme runtime (non-LuCI helper: color mode, mobile menu drawer)
 * Licensed under the Apache License 2.0.
 */
(function () {
	'use strict';

	var root = document.documentElement;
	var MODE_KEY = 'lusion-mode';
	var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

	function readMode() {
		try {
			var m = localStorage.getItem(MODE_KEY);
			return (m === 'light' || m === 'dark' || m === 'auto') ? m : 'auto';
		} catch (e) {
			return 'auto';
		}
	}

	function resolveDark(mode) {
		return mode === 'dark' || (mode === 'auto' && !!(mq && mq.matches));
	}

	function applyMode(mode) {
		var dark = resolveDark(mode);
		root.setAttribute('data-theme', dark ? 'dark' : 'light');
		root.setAttribute('data-darkmode', String(dark));

		var btns = document.querySelectorAll('#ls-mode [data-mode]');
		for (var i = 0; i < btns.length; i++)
			btns[i].classList.toggle('active', btns[i].getAttribute('data-mode') === mode);

		var compact = document.getElementById('ls-mode-compact');
		if (compact) {
			compact.setAttribute('data-current', mode);
			compact.setAttribute('title', mode === 'auto' ? '跟随系统' : (mode === 'dark' ? '夜间模式' : '日间模式'));
		}
	}

	function setMode(mode) {
		try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
		applyMode(mode);
	}

	function setMenuOpen(open) {
		document.body.classList.toggle('ls-menu-open', !!open);
		var panel = document.getElementById('ls-mobile-panel');
		if (panel)
			panel.setAttribute('aria-hidden', open ? 'false' : 'true');
	}

	function init() {
		applyMode(readMode());

		var modeWrap = document.getElementById('ls-mode');
		if (modeWrap) {
			modeWrap.addEventListener('click', function (ev) {
				var btn = ev.target.closest ? ev.target.closest('[data-mode]') : null;
				if (btn)
					setMode(btn.getAttribute('data-mode'));
			});
		}

		var compact = document.getElementById('ls-mode-compact');
		if (compact) {
			compact.addEventListener('click', function () {
				var order = ['auto', 'light', 'dark'];
				var cur = readMode();
				setMode(order[(order.indexOf(cur) + 1) % order.length]);
			});
		}

		if (mq) {
			var onChange = function () { if (readMode() === 'auto') applyMode('auto'); };
			if (mq.addEventListener) mq.addEventListener('change', onChange);
			else if (mq.addListener) mq.addListener(onChange);
		}

		var menuBtn = document.getElementById('ls-menu-btn');
		if (menuBtn)
			menuBtn.addEventListener('click', function () { setMenuOpen(!document.body.classList.contains('ls-menu-open')); });

		var scrim = document.getElementById('ls-scrim');
		if (scrim)
			scrim.addEventListener('click', function () { setMenuOpen(false); });

		var closeBtn = document.getElementById('ls-mobile-close');
		if (closeBtn)
			closeBtn.addEventListener('click', function () { setMenuOpen(false); });

		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape')
				setMenuOpen(false);
		});

		initTableScroll();
	}

	/* LuCI CBI tables are wider than a phone screen; wrap them so they can scroll sideways
	   instead of being clipped. Runs on initial load and whenever LuCI swaps the page view. */
	function wrapTables() {
		var root = document.getElementById('maincontent');
		if (!root)
			return;
		if (window.innerWidth > 900)
			return;
		var tables = root.querySelectorAll('.table');
		for (var i = 0; i < tables.length; i++) {
			var t = tables[i];
			var par = t.parentNode;
			if (!par || (par.classList && par.classList.contains('ls-table-scroll')))
				continue;
			var w = document.createElement('div');
			w.className = 'ls-table-scroll';
			par.insertBefore(w, t);
			w.appendChild(t);
		}
	}

	function initTableScroll() {
		wrapTables();
		var root = document.getElementById('maincontent');
		if (!root || !window.MutationObserver)
			return;
		var timer = null;
		new MutationObserver(function () {
			if (timer)
				clearTimeout(timer);
			timer = setTimeout(wrapTables, 30);
		}).observe(root, { childList: true, subtree: true });
		window.addEventListener('resize', function () {
			if (timer)
				clearTimeout(timer);
			timer = setTimeout(wrapTables, 120);
		});
	}

	window.Lusion = {
		mode: readMode,
		setMode: setMode,
		openMenu: function () { setMenuOpen(true); },
		closeMenu: function () { setMenuOpen(false); }
	};

	if (document.readyState === 'loading')
		document.addEventListener('DOMContentLoaded', init);
	else
		init();
})();