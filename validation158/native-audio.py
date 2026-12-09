"""Build a synthetic WinMM boundary without replacing the live Windows dependency."""
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
src = Path(sys.argv[1])
out = Path(sys.argv[2])

def replace_once(source, token, value):
    assert source.count(token) == 1, token
    return source.replace(token, value)

def extract(source, start, end):
    i = source.index(start)
    return source[i:source.index(end, i)]

raw = (src / 'ReceiverApp.cs').read_text(encoding='utf-8-sig')
window = extract(raw, '  bool SafePresent()', '  string replyPhraseScope=')
window += extract(raw, '  void DismissLocally(', '  bool CanBatchConfirm(')
fixture = (here / 'AudioDeliveryTest.cs').read_text(encoding='utf-8')
fixture = replace_once(fixture, ' /* BELL */', extract(raw, ' public sealed class Bell', ' public sealed partial class MainWindow'))
fixture = replace_once(fixture, ' /* WINDOW */', window)
fixture = replace_once(fixture, '[DllImport("winmm.dll")] public static extern int testWrites();', 'public static int testWrites(){return AudioOutput.SyntheticWrites;}')
fixture = replace_once(fixture, '[DllImport("winmm.dll")] public static extern void testReset(int failure);', 'public static void testReset(int failure){AudioOutput.SyntheticReset(failure);}')
(out / 'NativeAudioContract.cs').write_text(fixture, encoding='utf-8')
body = (src / 'AudioOutput.cs').read_text(encoding='utf-8-sig')
bodies = {
    'waveOutGetNumDevs': 'return 1;',
    'waveOutGetDevCaps': 'caps=new Caps{Name="synthetic"};return 0;',
    'waveOutOpen': 'handle=new IntPtr(1);return 0;',
    'waveOutPrepareHeader': 'return 0;',
    'waveOutWrite': '''SyntheticWrites++;if(SyntheticWrites==syntheticWriteFailure)return 1;
      var h=(Header)Marshal.PtrToStructure(p,typeof(Header));h.Flags|=1;Marshal.StructureToPtr(h,p,false);return 0;'''.replace('var h=', 'var header=').replace(';h.Flags', ';header.Flags').replace('ToPtr(h,', 'ToPtr(header,'),
    'waveOutUnprepareHeader': 'return 0;',
    'waveOutReset': 'return 0;',
    'waveOutClose': 'return 0;',
}
for function, fake in bodies.items():
    pattern = r'\[DllImport\("winmm\.dll"(?:,CharSet=CharSet\.Unicode)?\)\]static extern uint '+function+r'(\([^;\n]*\));'
    body, qty = re.subn(pattern, lambda m: 'static uint '+function+m[1]+'{'+fake+'}', body)
    assert qty == 1, function
body = replace_once(body, ' public static class AudioOutput {', '''
 public static class AudioOutput {
  internal static int SyntheticWrites,syntheticWriteFailure;
  internal static void SyntheticReset(int failure){SyntheticWrites=0;syntheticWriteFailure=failure;}''')
assert 'DllImport("winmm.dll")' not in body
(out / 'AudioOutputSyntheticBoundary.cs').write_text(body, encoding='utf-8')
