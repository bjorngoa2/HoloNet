namespace HoloNet.TvLauncher.Services;

/// <summary>One website the Web TV preview opens.</summary>
public sealed record WebTvService(string Title, string Url, string Icon, string AccentColor, string Description);

/// <summary>The streaming sites offered under Settings → Web TV preview.</summary>
public static class WebTvServices
{
    /// <summary>A folder name for a service's own sign-in profile, e.g. "Disney+" becomes "disney".</summary>
    public static string ProfileName(string title) =>
        new([.. title.ToLowerInvariant().Where(char.IsLetterOrDigit)]);

    public static readonly IReadOnlyList<WebTvService> All =
    [
        new("HBO Max", "https://play.max.com", "Video", "#5B2BE0",
            "HBO Max's own website inside HoloNet, using the built-in Edge engine."),
        new("Disney+", "https://www.disneyplus.com", "Video", "#113CCF",
            "Disney+'s own website inside HoloNet, using the built-in Edge engine."),
        new("Prime Video", "https://www.primevideo.com", "Video", "#00A8E1",
            "Prime Video's own website inside HoloNet, using the built-in Edge engine."),
        new("YouTube", "https://www.youtube.com/tv", "Play", "#FF0033",
            "YouTube's own website inside HoloNet, using the built-in Edge engine.")
    ];
}
