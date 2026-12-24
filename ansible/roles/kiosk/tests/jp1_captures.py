"""What a real JAMJUM JP-1 said and was told, captured by the JP-Pwned project from their own unit
(tests/fixtures of https://github.com/drcircuit/JP-Pwned) and used by test_studio_lights.py. Their
captures, under their licence:

MIT License

Copyright (c) 2026 JP-Pwned contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""
import base64
import zlib

# The editor changing one colour (color-49.syx): all pads ff6a00, pad 1 chosen.
COLOURS = bytes.fromhex(
    "f07832453a03000000007e0350761f00357f01287b0f405a7f00547d07206d3f006a7e0350761f00357f01287b0f405a"
    "7f00547d07206d3f006a7e0350761f404c137e2b7b0f2031f7"
)

# The editor choosing pad bank 1, 2 and 3 (bank1-39.syx, bank2-592.syx, bank3-724.syx): the pad's own
# status said back with only the bank changed.
BANKS = [bytes.fromhex(x) for x in (
    "f0783241020200003c00000800000000193200386b52254b162d5a346952254b162d5a34695225403f1234121b05f7",
    "f0783241020200003c00020800000000193200386b52254b162d5a346952254b162d5a34695225403f1234121305f7",
    "f0783241020200003c00040800000000193200386b52254b162d5a346952254b162d5a34695225403f1234120b05f7",
)]

# The pad's answer when it is asked for its settings (preset.syx), 952 bytes, compressed.
PRESET = zlib.decompress(base64.b64decode(
    "eNrt0klLw1AUhuHvJqkdFFNbcEJJHGqd0NIiKBRyHcARreKiuDGKqAhqRNCAMfcvu3Prd4JrXbnz7nKf95xkkY+4Ob7ZAk8b"
    "8Ta0i3QAcHTgwFGRqzCJZAphAaYA3wo9C3vSoSpdlHV+1s1Jp0vSdbOum+0blC7MSdfOuoZ0fp90ZVu662zfqHSdHnaVsoqW"
    "NypIaw0rPHfqSPbB+eIJ4qF17q8s0i3urd2KL9Ej8ZA+wb2VHZkfofs2fYUecm/xga766VcyP07virfpnTw9oV+4dFic9+ll"
    "h75J1wV6SfH9A/QxujVN3xHfozeK9GH6RJW+KvN1OnL0Y7pfos+ouH4f4C61Oy8eVoyafXP1mcHpe97/+T52oQ2Q5BEGQGoj"
    "8gCj8Mv91dhTcF00rcPYe94yI/XkaO3SHFTTm5/vVTd+dXWvSZV+evQKVST2hqWD8jzi/GUPjB8hcrf6kapdFXry52DS1sH3"
    "d3LPwpsr39M85PP/+YvTyH1+AVcPd7I="
))
