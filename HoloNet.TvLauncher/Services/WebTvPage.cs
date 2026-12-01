using System.IO;
using System.Reflection;
using System.Text.Json;

namespace HoloNet.TvLauncher.Services;

/// <summary>What the page's <c>window.holonet.press</c> did with a controller button.</summary>
public enum WebTvPressResult
{
    /// <summary>The page used the button (moved focus, clicked, played, closed a dialog...).</summary>
    Handled,

    /// <summary>The page has nothing to close, so the launcher should go back a page (or leave).</summary>
    History,

    /// <summary>The page has no use for the button.</summary>
    Ignored
}

/// <summary>What the page reports for the diagnostics bar: its copy protection and the playing resolution.</summary>
/// <remarks>A <c>null</c> DRM value means the page hasn't finished checking yet.</remarks>
public sealed record WebTvStatus(
    bool? Widevine,
    bool? PlayReady,
    bool? PlayReadyHardware,
    int? VideoWidth,
    int? VideoHeight);

/// <summary>
/// The launcher's side of the conversation with <c>Web/holonet-tv.js</c>, the script injected into
/// every page the Web TV window opens: loading the script, turning controller buttons into the
/// calls it understands and reading what it answers.
/// </summary>
public static class WebTvPage
{
    private const string ScriptResourceName = "holonet-tv.js";

    public static string LoadScript()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(ScriptResourceName)
            ?? throw new InvalidOperationException($"The embedded script {ScriptResourceName} is missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    /// <summary>The name the page script knows a button by, or <c>null</c> for buttons it doesn't use.</summary>
    public static string? ScriptButtonName(GamepadButton button) => button switch
    {
        GamepadButton.Up => "up",
        GamepadButton.Down => "down",
        GamepadButton.Left => "left",
        GamepadButton.Right => "right",
        GamepadButton.Confirm => "confirm",
        GamepadButton.Cancel => "cancel",
        _ => null
    };

    /// <summary>The script that sends a button to the page and returns its answer.</summary>
    public static string PressScript(string scriptButtonName) =>
        $"window.holonet ? window.holonet.press('{scriptButtonName}') : null";

    public const string StatusScript = "window.holonet ? window.holonet.status() : null";

    /// <summary>
    /// Reads the JSON answer of <see cref="PressScript"/>. A page without the script (an error page,
    /// say) answers nothing, which counts as "go back" for Cancel so the viewer is never stuck.
    /// </summary>
    public static WebTvPressResult ParsePress(string? scriptResultJson, GamepadButton button)
    {
        var parsed = TryParse(scriptResultJson);
        var answer = parsed?.ValueKind == JsonValueKind.String ? parsed.Value.GetString() : null;
        return answer switch
        {
            "handled" => WebTvPressResult.Handled,
            "history" => WebTvPressResult.History,
            "ignored" => WebTvPressResult.Ignored,
            _ => button == GamepadButton.Cancel ? WebTvPressResult.History : WebTvPressResult.Ignored
        };
    }

    /// <summary>Reads the JSON answer of <see cref="StatusScript"/>; <c>null</c> when the page has no script.</summary>
    public static WebTvStatus? ParseStatus(string? scriptResultJson)
    {
        if (TryParse(scriptResultJson) is not { ValueKind: JsonValueKind.Object } root)
            return null;

        var drm = root.TryGetProperty("drm", out var d) ? d : default;
        int? Dimension(string name) =>
            root.TryGetProperty("video", out var v) && v.ValueKind == JsonValueKind.Object && v.TryGetProperty(name, out var n)
                ? n.GetInt32()
                : null;

        return new WebTvStatus(
            Flag(drm, "widevine"),
            Flag(drm, "playready"),
            Flag(drm, "playreadyHardware"),
            Dimension("width"),
            Dimension("height"));
    }

    /// <summary>The diagnostics bar's text, e.g. "Widevine ✓ · PlayReady ✓ · PlayReady hardware ✗ · Playing 1920×1080".</summary>
    public static string FormatDiagnostics(WebTvStatus? status)
    {
        if (status is null)
            return "No page loaded";

        var playing = status.VideoWidth is { } w && status.VideoHeight is { } h ? $"Playing {w}×{h}" : "Not playing";
        return $"Widevine {Mark(status.Widevine)} · PlayReady {Mark(status.PlayReady)} · "
            + $"PlayReady hardware {Mark(status.PlayReadyHardware)} · {playing}";
    }

    private static string Mark(bool? supported) => supported switch
    {
        true => "✓",
        false => "✗",
        null => "…"
    };

    private static bool? Flag(JsonElement drm, string name) =>
        drm.ValueKind == JsonValueKind.Object && drm.TryGetProperty(name, out var value) && value.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? value.GetBoolean()
            : null;

    private static JsonElement? TryParse(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return null;

        try
        {
            return JsonDocument.Parse(json).RootElement.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
