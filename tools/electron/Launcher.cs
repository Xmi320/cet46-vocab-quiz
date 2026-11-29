using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        string dir = Path.GetDirectoryName(Application.ExecutablePath);
        string core = Path.Combine(dir, "core.exe");

        if (!File.Exists(core))
        {
            MessageBox.Show(
                "找不到 core.exe。\n请确认「英语测试」整个文件夹是完整的，不要只拷贝 exe。",
                "英语测试", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        // 离线单窗口应用:关闭 Chromium 沙箱与 GPU 加速,兼容老机器/受限环境
        string arguments = "--no-sandbox --disable-gpu";
        foreach (string a in args)
        {
            arguments += " \"" + a.Replace("\"", "\\\"") + "\"";
        }

        ProcessStartInfo psi = new ProcessStartInfo(core, arguments);
        psi.WorkingDirectory = dir;
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;

        try
        {
            Process.Start(psi);
        }
        catch (Exception ex)
        {
            MessageBox.Show("启动失败：" + ex.Message, "英语测试", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
