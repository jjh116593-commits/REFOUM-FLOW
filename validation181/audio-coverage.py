"""Add the new privacy surface only to the window doubles used by the audio fixture."""
import sys,runpy
from pathlib import Path
runpy.run_path(str(Path(__file__).resolve().parent.parent/'validation158/native-audio.py'))
p=Path(sys.argv[2])/'NativeAudioContract.cs'
source=p.read_text()
def before(anchor, code):
    global source
    assert source.count(anchor)==1, anchor
    source=source.replace(anchor,code+'\n'+anchor)
before('  public bool OnDesktop,Visible;', '''  public int Hides;
  public void Hide(){OnDesktop=Visible=false;Hides++;}''')
before('  public bool PopupFault;', '''  public bool lock180;
  public int HiddenCalls {get{return popup.Hides;}}
  public string LastNotification;
  void Notify180(string kind){LastNotification=kind;}''')
before('   var overlapping=new MainWindow(MakeBell());','''   var covered=new MainWindow(MakeBell());covered.lock180=true;
   var privateCall=new Notice{Id="covered-call",Text="synthetic private name"};
   covered.Arrive(privateCall);Idle(covered.Audio);
   Check(!privateCall.PopupShown&&covered.HiddenCalls>0&&covered.LastNotification=="call"&&testWrites()==1&&covered.HasReceipt(privateCall.Id,false,true),
     "privacy cover hides details, preserves one call cue and emits no visible receipt");
   covered.lock180=false;covered.RetryPopup();Idle(covered.Audio);
   Check(testWrites()==1&&privateCall.PopupShown&&covered.HasReceipt(privateCall.Id,true,true),
     "removing privacy cover restores the pending call without repeating audio");
   testReset(0);''')
p.write_text(source)
