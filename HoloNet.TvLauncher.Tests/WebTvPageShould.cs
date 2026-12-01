using HoloNet.TvLauncher.Services;

namespace HoloNet.TvLauncher.Tests;

public class WebTvPageShould
{
    [Fact]
    public void LoadTheEmbeddedPageScript_ThatExposesPressAndStatus()
    {
        var script = WebTvPage.LoadScript();

        Assert.Contains("window.holonet = { press, status }", script);
    }

    [Theory]
    [InlineData(GamepadButton.Up, "up")]
    [InlineData(GamepadButton.Confirm, "confirm")]
    [InlineData(GamepadButton.Cancel, "cancel")]
    [InlineData(GamepadButton.Secondary, null)]
    public void NameOnlyTheButtonsThePageUnderstands(GamepadButton button, string? expected) =>
        Assert.Equal(expected, WebTvPage.ScriptButtonName(button));

    [Theory]
    [InlineData("\"handled\"", GamepadButton.Cancel, WebTvPressResult.Handled)]
    [InlineData("\"history\"", GamepadButton.Cancel, WebTvPressResult.History)]
    [InlineData("\"ignored\"", GamepadButton.Left, WebTvPressResult.Ignored)]
    [InlineData("null", GamepadButton.Cancel, WebTvPressResult.History)]
    [InlineData("null", GamepadButton.Down, WebTvPressResult.Ignored)]
    [InlineData(null, GamepadButton.Cancel, WebTvPressResult.History)]
    public void ReadThePagesAnswerToAButton_LettingBackLeaveWhenThePageSaysNothing(
        string? answer, GamepadButton button, WebTvPressResult expected) =>
        Assert.Equal(expected, WebTvPage.ParsePress(answer, button));

    [Fact]
    public void ReadAndFormatWhatThePageCanPlay()
    {
        var status = WebTvPage.ParseStatus(
            """{"drm":{"widevine":true,"playready":true,"playreadyHardware":false},"video":{"width":1920,"height":1080}}""");

        Assert.Equal(
            "Widevine ✓ · PlayReady ✓ · PlayReady hardware ✗ · Playing 1920×1080",
            WebTvPage.FormatDiagnostics(status));
    }

    [Fact]
    public void ShowChecksStillRunningAndNoVideo_BeforeThePageHasAnswered()
    {
        var status = WebTvPage.ParseStatus("""{"drm":{"widevine":true},"video":null}""");

        Assert.Equal(
            "Widevine ✓ · PlayReady … · PlayReady hardware … · Not playing",
            WebTvPage.FormatDiagnostics(status));
        Assert.Equal("No page loaded", WebTvPage.FormatDiagnostics(WebTvPage.ParseStatus("null")));
    }

    [Fact]
    public void GiveEachServiceItsOwnSignInProfile()
    {
        var profiles = WebTvServices.All.Select(s => WebTvServices.ProfileName(s.Title)).ToList();

        Assert.Equal(["hbomax", "disney", "primevideo", "youtube"], profiles);
    }
}
