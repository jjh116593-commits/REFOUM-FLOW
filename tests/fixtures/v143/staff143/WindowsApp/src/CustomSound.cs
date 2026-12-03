using System;
using System.IO;
using System.Text;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
namespace RefoumReceiver {
 public static class CustomSound {
  public static string Import(string path){var info=new FileInfo(path);if(info.Length>10*1024*1024)throw new ArgumentException("10MB 이하 WAV 파일을 선택하세요.");byte[] bytes=File.ReadAllBytes(path);int offset,length;Validate(bytes,out offset,out length);string name;using(var hash=SHA256.Create())name=BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-","").ToLowerInvariant()+".wav";string dir=Path.Combine(Storage.Dir,"sounds");Directory.CreateDirectory(dir);string dest=Path.Combine(dir,name);if(!File.Exists(dest)){string temp=dest+"."+Guid.NewGuid().ToString("N")+".tmp";try{File.WriteAllBytes(temp,bytes);File.Move(temp,dest);}finally{if(File.Exists(temp))File.Delete(temp);}}return name;}
  public static byte[] Read(string name){if(!Regex.IsMatch(name??"",@"\A[a-f0-9]{64}\.wav\z"))throw new InvalidDataException("저장된 음원 이름 오류");string path=Path.Combine(Storage.Dir,"sounds",name);if(new FileInfo(path).Length>10*1024*1024)throw new InvalidDataException("음원 크기 초과");byte[] bytes=File.ReadAllBytes(path);int offset,length;Validate(bytes,out offset,out length);return bytes;}
  public static void Validate(byte[] b,out int offset,out int length){offset=length=0;if(b.Length<44||b.Length>10*1024*1024||Encoding.ASCII.GetString(b,0,4)!="RIFF"||Encoding.ASCII.GetString(b,8,4)!="WAVE")throw new ArgumentException("PCM WAV 파일이 필요합니다. MP3는 WAV로 변환 후 선택하세요.");bool fmt=false;int align=0,rate=0;
   for(int p=12;p+8<=b.Length;){uint size=BitConverter.ToUInt32(b,p+4);long end=(long)p+8+size;if(end>b.Length)throw new ArgumentException("손상된 WAV 파일입니다.");string tag=Encoding.ASCII.GetString(b,p,4);int start=p+8;
    if(tag=="fmt "){if(size<16)throw new ArgumentException("WAV 형식 오류");int format=BitConverter.ToUInt16(b,start),channels=BitConverter.ToUInt16(b,start+2),bits=BitConverter.ToUInt16(b,start+14);rate=BitConverter.ToInt32(b,start+4);align=BitConverter.ToUInt16(b,start+12);if(format!=1||(channels!=1&&channels!=2)||bits!=16||rate<8000||rate>96000||align!=channels*2)throw new ArgumentException("16bit PCM WAV(모노/스테레오, 8~96kHz)를 선택하세요.");fmt=true;}
    if(tag=="data"){offset=start;length=(int)size;}long next=end+(size%2);if(next>Int32.MaxValue)throw new ArgumentException("WAV 크기 오류");p=(int)next;
   }
   if(!fmt||length==0||length%align!=0||length/(double)(align*rate)>15)throw new ArgumentException("0~15초 길이의 정상적인 PCM WAV 파일을 선택하세요.");
  }
  public static byte[] Scale(byte[] bytes,int volume){int offset,length;Validate(bytes,out offset,out length);double gain=Math.Max(0,Math.Min(100,volume))/100.0;for(int i=offset;i<offset+length;i+=2){short s=(short)(BitConverter.ToInt16(bytes,i)*gain);bytes[i]=(byte)(s&255);bytes[i+1]=(byte)((s>>8)&255);}return bytes;}
 }
}
