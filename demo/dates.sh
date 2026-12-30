#!/bin/bash
# Remet aux papiers d'exemple leurs dates d'origine, notées dans dates.txt : git ne les garde pas.
cd "$(dirname "$0")" && [ -f dates.txt ] || exit 0
while read -r d f; do [ ! -f "$f" ] || touch -t "$d" "$f"; done < dates.txt
