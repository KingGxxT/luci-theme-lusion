#!/usr/bin/env python3
"""
Lusion — build an OpenWrt .ipk (opkg) from this repository without the SDK.

Outputs (in ./dist):
  luci-theme-lusion_<version>-<release>_all.ipk
  lusion-files-v<version>.tar.gz      (data.tar.gz payload, for apk/file-mode installs)
  SHA256SUMS
"""
import hashlib
import io
import os
import sys
import tarfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

VERSION = open(os.path.join(ROOT, "root/usr/share/lusion/version")).read().strip()
RELEASE = "1"
PKG = "luci-theme-lusion"
ARCH = "all"

MAPPINGS = [
    ("root", ""),
    ("htdocs", "www"),
    ("ucode/template", "usr/share/ucode/luci/template"),
]


def collect():
    """Return [(relative_path, abs_source, mode)]."""
    items = []
    for src, prefix in MAPPINGS:
        base = os.path.join(ROOT, src)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames.sort()
            for fn in sorted(filenames):
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, base)
                if rel.startswith("."):
                    continue
                dest = os.path.join(prefix, rel) if prefix else rel
                dest = dest.replace(os.sep, "/")
                mode = "0755" if os.access(full, os.X_OK) and not fn.endswith(".js") and not fn.endswith(".css") else "0644"
                if fn.endswith((".sh", ".ut")) and src == "root":
                    mode = "0644"
                if fn in ("85_luci-theme-lusion", "lusion-pon"):
                    mode = "0755"
                items.append((dest, full, mode))
    return items


def tgz_add_bytes(tar, name, data, mode="0644", mtime=None):
    info = tarfile.TarInfo(name)
    info.size = len(data)
    info.mode = int(mode, 8)
    info.uid = info.gid = 0
    info.uname = info.gname = "root"
    info.mtime = mtime or int(time.time())
    tar.addfile(info, io.BytesIO(data))


def build_data_tar(items, files_list):
    buf = io.BytesIO()
    mtime = int(time.time())
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        dirs = set()
        for dest, src, mode in items:
            parts = dest.split("/")[:-1]
            for i in range(1, len(parts) + 1):
                d = "/".join(parts[:i])
                if d not in dirs:
                    dirs.add(d)
                    di = tarfile.TarInfo("./" + d)
                    di.type = tarfile.DIRTYPE
                    di.mode = 0o755
                    di.uid = di.gid = 0
                    di.uname = di.gname = "root"
                    di.mtime = mtime
                    tar.addfile(di)
            ti = tarfile.TarInfo("./" + dest)
            ti.size = os.path.getsize(src)
            ti.mode = int(mode, 8)
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = "root"
            ti.mtime = mtime
            with open(src, "rb") as fh:
                tar.addfile(ti, fh)
        # generated file list (used by install.sh --files uninstall)
        tgz_add_bytes(tar, "./usr/share/lusion/files.list", files_list.encode(), "0644", mtime)
    return buf.getvalue()


POSTINST = """#!/bin/sh
[ -n "$IPKG_INSTROOT" ] && exit 0
if [ -z "$PKG_UPGRADE" ]; then
	[ -x /etc/uci-defaults/85_luci-theme-lusion ] && /etc/uci-defaults/85_luci-theme-lusion
fi
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache 2>/dev/null
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
"""

POSTRM = """#!/bin/sh
[ -n "$IPKG_INSTROOT" ] && exit 0
[ "$1" = upgrade ] && exit 0
uci -q delete luci.themes.Lusion
if [ "$(uci -q get luci.main.mediaurlbase)" = "/luci-static/lusion" ]; then
	if [ -d /www/luci-static/bootstrap ]; then
		uci set luci.main.mediaurlbase=/luci-static/bootstrap
	elif [ -d /www/luci-static/argon ]; then
		uci set luci.main.mediaurlbase=/luci-static/argon
	else
		uci -q delete luci.main.mediaurlbase
	fi
fi
uci commit luci
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache 2>/dev/null
/etc/init.d/rpcd reload >/dev/null 2>&1 || true
exit 0
"""


def build_control_tar(installed_size):
    control = f"""Package: {PKG}
Version: {VERSION}-{RELEASE}
Depends: libc, luci-base
Source: https://github.com/cheneylaw/luci-theme-lusion
SourceName: {PKG}
License: Apache-2.0
Section: luci
SourceDateEpoch: {int(time.time())}
Architecture: {ARCH}
Installed-Size: {installed_size}
Maintainer: cheneylaw <https://github.com/cheneylaw>
Description: Lusion - glass-style LuCI theme (dashboard, PON optical module, mobile dock)
"""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        tgz_add_bytes(tar, "./control", control.encode())
        tgz_add_bytes(tar, "./conffiles", b"/etc/config/lusion\n")
        tgz_add_bytes(tar, "./postinst", POSTINST.encode(), "0755")
        tgz_add_bytes(tar, "./postrm", POSTRM.encode(), "0755")
    return buf.getvalue()


def ar_member(name, data):
    hdr = f"{name:<16}{int(time.time()):<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}`\n".encode()
    out = hdr + data
    if len(data) % 2:
        out += b"\n"
    return out


def main():
    os.makedirs(DIST, exist_ok=True)
    items = collect()
    total = sum(os.path.getsize(s) for _, s, _ in items)

    # usr/share/lusion/files.list is generated; account for it in the file list too
    rels = [d for d, _, _ in items] + ["usr/share/lusion/files.list"]
    files_list = "\n".join("/" + r for r in sorted(rels)) + "\n"

    data_tar = build_data_tar(items, files_list)
    control_tar = build_control_tar(total // 1024)

    ipk_name = f"{PKG}_{VERSION}-{RELEASE}_all.ipk"
    ipk_path = os.path.join(DIST, ipk_name)
    with open(ipk_path, "wb") as fh:
        fh.write(b"!<arch>\n")
        fh.write(ar_member("debian-binary", b"2.0\n"))
        fh.write(ar_member("control.tar.gz", control_tar))
        fh.write(ar_member("data.tar.gz", data_tar))

    files_name = f"lusion-files-v{VERSION}.tar.gz"
    files_path = os.path.join(DIST, files_name)
    with open(files_path, "wb") as fh:
        fh.write(data_tar)

    sums = {}
    for p in (ipk_path, files_path):
        sums[os.path.basename(p)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
    with open(os.path.join(DIST, "SHA256SUMS"), "w") as fh:
        for n, h in sums.items():
            fh.write(f"{h}  {n}\n")

    print(f"built {ipk_path} ({os.path.getsize(ipk_path)} bytes, {len(rels)} files)")
    print(f"built {files_path} ({os.path.getsize(files_path)} bytes)")
    for n, h in sums.items():
        print(f"  {h}  {n}")


if __name__ == "__main__":
    main()