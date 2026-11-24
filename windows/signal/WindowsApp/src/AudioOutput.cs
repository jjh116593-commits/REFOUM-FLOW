using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
namespace RefoumReceiver {
 public static class AudioOutput {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct Caps {public ushort Mid,Pid;public uint Version;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string Name;public uint Formats;public ushort Channels,Reserved;public uint Support;}
  [StructLayout(LayoutKind.Sequential,Pack=2)]struct Format {public ushort Tag,Channels;public uint Rate,Bytes;public ushort Align,Bits,Size;}
  [StructLayout(LayoutKind.Sequential)]struct Header {public IntPtr Data;public uint Length,Recorded;public UIntPtr User;public uint Flags,Loops;public IntPtr Next;public UIntPtr Reserved;}
  [DllImport("winmm.dll")]static extern uint waveOutGetNumDevs();
  [DllImport("winmm.dll",CharSet=CharSet.Unicode)]static extern uint waveOutGetDevCaps(UIntPtr id,out Caps caps,uint size);
  [DllImport("winmm.dll")]static extern uint waveOutOpen(out IntPtr handle,uint id,ref Format f,IntPtr cb,IntPtr instance,uint flags);
  [DllImport("winmm.dll")]static extern uint waveOutPrepareHeader(IntPtr h,IntPtr p,uint size);
  [DllImport("winmm.dll")]static extern uint waveOutWrite(IntPtr h,IntPtr p,uint size);
  [DllImport("winmm.dll")]static extern uint waveOutUnprepareHeader(IntPtr h,IntPtr p,uint size);
  [DllImport("winmm.dll")]static extern uint waveOutReset(IntPtr h);
  [DllImport("winmm.dll")]static extern uint waveOutClose(IntPtr h);
  public static List<string> Names(){var a=new List<string>();for(uint i=0;i<waveOutGetNumDevs();i++){Caps c;if(waveOutGetDevCaps(new UIntPtr(i),out c,(uint)Marshal.SizeOf(typeof(Caps)))==0)a.Add(c.Name);}return a;}
  static uint Resolve(string name){if(String.IsNullOrEmpty(name))return UInt32.MaxValue;uint result=0;int found=0;for(uint i=0;i<waveOutGetNumDevs();i++){Caps c;if(waveOutGetDevCaps(new UIntPtr(i),out c,(uint)Marshal.SizeOf(typeof(Caps)))==0&&c.Name==name){result=i;found++;}}if(found!=1)throw new IOException(found==0?"지정한 스피커가 연결되어 있지 않습니다.":"같은 이름의 스피커가 여러 개입니다. 출력 장치를 구분해 주세요.");return result;}
  static void Check(uint code){if(code!=0)throw new IOException("알림 출력 장치 오류: "+code);}
  public static void Play(byte[] wav,string device,Func<bool> cancelled){
   if(wav.Length<44)throw new IOException("음원 형식 오류");Format f=new Format();int data=0,length=0;
   for(int p=12;p+8<=wav.Length;){uint size=BitConverter.ToUInt32(wav,p+4);if((long)p+8+size>wav.Length)throw new IOException("음원 길이 오류");string tag=Encoding.ASCII.GetString(wav,p,4);if(tag=="fmt "&&size>=16){f.Tag=BitConverter.ToUInt16(wav,p+8);f.Channels=BitConverter.ToUInt16(wav,p+10);f.Rate=BitConverter.ToUInt32(wav,p+12);f.Bytes=BitConverter.ToUInt32(wav,p+16);f.Align=BitConverter.ToUInt16(wav,p+20);f.Bits=BitConverter.ToUInt16(wav,p+22);}if(tag=="data"){data=p+8;length=(int)size;}p=checked(p+8+(int)size+(int)(size%2));}
   if(f.Tag!=1||length<=0||f.Bytes==0)throw new IOException("PCM 출력 형식 오류");if(cancelled())return;
   IntPtr h=IntPtr.Zero,buffer=IntPtr.Zero,header=IntPtr.Zero;bool prepared=false;uint hs=(uint)Marshal.SizeOf(typeof(Header));
   try{Check(waveOutOpen(out h,Resolve(device),ref f,IntPtr.Zero,IntPtr.Zero,0));buffer=Marshal.AllocHGlobal(length);Marshal.Copy(wav,data,buffer,length);header=Marshal.AllocHGlobal((int)hs);Marshal.StructureToPtr(new Header{Data=buffer,Length=(uint)length},header,false);Check(waveOutPrepareHeader(h,header,hs));prepared=true;Check(waveOutWrite(h,header,hs));var until=DateTime.UtcNow.AddSeconds(length/(double)f.Bytes+10);
    while((((Header)Marshal.PtrToStructure(header,typeof(Header))).Flags&1)==0){if(cancelled()){waveOutReset(h);return;}if(DateTime.UtcNow>until)throw new IOException("음원 출력 응답 시간 초과");Thread.Sleep(15);}
   }finally{if(h!=IntPtr.Zero){waveOutReset(h);if(prepared)waveOutUnprepareHeader(h,header,hs);waveOutClose(h);}if(header!=IntPtr.Zero)Marshal.FreeHGlobal(header);if(buffer!=IntPtr.Zero)Marshal.FreeHGlobal(buffer);}
  }
 }
}
