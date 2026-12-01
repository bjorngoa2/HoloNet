using System.IO;
using HoloNet.TvLauncher.Views;

namespace HoloNet.TvLauncher.Services;

public interface IWebTvLauncher
{
    /// <summary>
    /// Opens <paramref name="url"/> fullscreen in the launcher's own web view and
    /// completes when the viewer leaves it. Returns <c>null</c> on success, or why it couldn't open.
    /// </summary>
    Task<string?> RunAsync(string title, string url);
}

public sealed class WebTvLauncher(IGamepadService gamepad) : IWebTvLauncher
{
    public async Task<string?> RunAsync(string title, string url)
    {
        var userDataFolder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "HoloNet", "WebTv", WebTvServices.ProfileName(title));
        try
        {
            await new WebTvWindow(title, url, gamepad, userDataFolder).ShowAndWaitAsync();
            return null;
        }
        catch (Exception exception)
        {
            return $"The web view couldn't start. Is the Microsoft Edge WebView2 runtime installed? ({exception.Message})";
        }
    }
}
