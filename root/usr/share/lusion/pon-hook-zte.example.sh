#!/bin/sh
# Lusion PON hook for ZTE ZX279133 native PON devices (SG350H / F7607P etc.)
# using the firmware's `zte-ponctl` status tool.
#
# Install:
#   cp /usr/share/lusion/pon-hook-zte.example.sh /etc/lusion/pon-hook.sh
#   chmod +x /etc/lusion/pon-hook.sh
#
OUT=$(zte-ponctl 2>/dev/null)
[ -z "$OUT" ] && { echo '{"present":false}'; exit 0; }

MODEL=$(echo "$OUT" | sed -n 's/^Model \/ Factory SN *: *\([^ ]*\).*/\1/p')
MODE_RAW=$(echo "$OUT" | sed -n 's/^PON Mode \/ State *: *\([a-z0-9]*\) *-> *\([A-Za-z0-9]*\).*/\1/p')
STATE=$(echo "$OUT" | sed -n 's/^PON Mode \/ State *: *[a-z0-9]* *-> *\([A-Za-z0-9]*\).*/\1/p')

case "$MODE_RAW" in
	gpon)  MODE="GPON" ;;
	xgpon) MODE="XGS-PON" ;;
	xepon) MODE="XGS-PON" ;;
	epon)  MODE="EPON" ;;
	"")    MODE="" ;;
	*)     MODE=$(echo "$MODE_RAW" | tr 'a-z' 'A-Z') ;;
esac

DDM=$(echo "$OUT" | grep -m1 'Optical DDM')
RX=$(echo "$DDM" | sed -n 's/.*RX=\([-0-9.]*\) *dBm.*/\1/p')
TX=$(echo "$DDM" | sed -n 's/.*TX=\([-0-9.]*\) *dBm.*/\1/p')
TEMP=$(echo "$DDM" | sed -n 's/.*Temp=\([-0-9.]*\) *C.*/\1/p')
VCC=$(echo "$DDM" | sed -n 's/.*Vcc=\([-0-9.]*\) *V.*/\1/p')

printf '{"present":true,"source":"hook","state":"%s","mode":"%s","rx":%s,"tx":%s,"temp":%s,"voltage":%s,"vendor":"ZTE","model":"%s"}\n' \
	"$STATE" "$MODE" "${RX:-0}" "${TX:-0}" "${TEMP:-0}" "${VCC:-0}" "$MODEL"