using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using HoloNet.TvLauncher.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace HoloNet.TvLauncher.Views;

/// <summary>
/// A fullscreen window showing a streaming service's real website in WebView2 (the Edge engine),
/// driven by the controller: every button goes to the injected <c>Web/holonet-tv.js</c> (see
/// <see cref="WebTvPage"/>), which moves a focus ring around the page and controls the video.
/// A bar along the bottom shows the button hints and what the engine can play. Each service has
/// its own user-data folder, so its sign-in is kept apart from the others.
/// </summary>
public sealed class WebTvWindow : Window
{
    private static readonly TimeSpan StatusInterval = TimeSpan.FromSeconds(1);

    private readonly string _url;
    private readonly IGamepadService _gamepad;
    private readonly string _userDataFolder;
    private readonly WebView2 _webView = new();
    private readonly TextBlock _hints = new();
    private readonly TextBlock _diagnostics = new();
    private readonly DispatcherTimer _statusTimer = new() { Interval = StatusInterval };
    private readonly TaskCompletionSource _closed = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public WebTvWindow(string title, string url, IGamepadService gamepad, string userDataFolder)
    {
        _url = url;
        _gamepad = gamepad;
        _userDataFolder = userDataFolder;

        Title = title;
        WindowStyle = WindowStyle.None;
        WindowState = WindowState.Maximized;
        ResizeMode = ResizeMode.NoResize;
        Background = Brushes.Black;
        Content = BuildLayout();

        Loaded += async (_, _) => await InitializeAsync();
        Closed += (_, _) => Cleanup();
        _statusTimer.Tick += async (_, _) => await RefreshDiagnosticsAsync();
        _gamepad.ButtonPressed += OnButtonPressed;
        _gamepad.ControllerKindChanged += OnControllerKindChanged;
        ShowHints(_gamepad.CurrentControllerKind);
    }

    /// <summary>Shows the window and completes when it closes; faults if the web view can't start.</summary>
    public Task ShowAndWaitAsync()
    {
        Show();
        ForegroundWindows.TakeForeground(this);
        return _closed.Task;
    }

    private Grid BuildLayout()
    {
        var grid = new Grid();
        grid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        grid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

        _webView.CreationProperties = new CoreWebView2CreationProperties
        {
            UserDataFolder = _userDataFolder,
            AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required"
        };
        Grid.SetRow(_webView, 0);
        grid.Children.Add(_webView);

        _hints.Foreground = Brushes.White;
        _diagnostics.Foreground = new SolidColorBrush(Color.FromRgb(0xB8, 0xC0, 0xCC));
        _diagnostics.HorizontalAlignment = HorizontalAlignment.Right;
        foreach (var text in new[] { _hints, _diagnostics })
        {
            text.FontSize = 18;
            text.VerticalAlignment = VerticalAlignment.Center;
        }

        var bar = new Grid { Margin = new Thickness(32, 0, 32, 0) };
        bar.Children.Add(_hints);
        bar.Children.Add(_diagnostics);
        var barBorder = new Border
        {
            Height = 48,
            Background = new SolidColorBrush(Color.FromRgb(0x10, 0x14, 0x1A)),
            Child = bar
        };
        Grid.SetRow(barBorder, 1);
        grid.Children.Add(barBorder);
        return grid;
    }

    private async Task InitializeAsync()
    {
        try
        {
            Directory.CreateDirectory(_userDataFolder);
            await _webView.EnsureCoreWebView2Async();
            await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(WebTvPage.LoadScript());

            // Sign-in pop-ups and "open in new tab" links stay in this one view, since there's no tab bar.
            _webView.CoreWebView2.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                _webView.CoreWebView2.Navigate(e.Uri);
            };
            _webView.CoreWebView2.Navigate(_url);
            _webView.Focus();
            _statusTimer.Start();
        }
        catch (Exception exception)
        {
            _closed.TrySetException(exception);
            Close();
        }
    }

    private void OnButtonPressed(object? sender, GamepadButton button) =>
        Dispatcher.InvokeAsync(() => HandleButtonAsync(button));

    private void OnControllerKindChanged(object? sender, GamepadKind kind) =>
        Dispatcher.InvokeAsync(() => ShowHints(kind));

    private async Task HandleButtonAsync(GamepadButton button)
    {
        if (_webView.CoreWebView2 is not { } web)
            return;

        switch (button)
        {
            case GamepadButton.Quit:
                Close();
                return;
            case GamepadButton.Refresh:
                web.Reload();
                return;
        }

        if (WebTvPage.ScriptButtonName(button) is not { } name)
            return;

        var answer = await web.ExecuteScriptAsync(WebTvPage.PressScript(name));
        if (WebTvPage.ParsePress(answer, button) != WebTvPressResult.History)
            return;

        if (web.CanGoBack)
            web.GoBack();
        else
            Close();
    }

    private async Task RefreshDiagnosticsAsync()
    {
        if (_webView.CoreWebView2 is not { } web)
            return;

        var answer = await web.ExecuteScriptAsync(WebTvPage.StatusScript);
        _diagnostics.Text = WebTvPage.FormatDiagnostics(WebTvPage.ParseStatus(answer));
    }

    private void ShowHints(GamepadKind kind)
    {
        string Symbol(PromptButton button) => ButtonPrompts.For(kind, button).Symbol;
        _hints.Text = $"{Symbol(PromptButton.DPad)} Move    {Symbol(PromptButton.Confirm)} Select / Play-Pause    "
            + $"{Symbol(PromptButton.LeftRight)} Skip 10 s    {Symbol(PromptButton.Cancel)} Back    "
            + $"Hold {Symbol(PromptButton.View)} + {Symbol(PromptButton.Menu)} Exit";
    }

    private void Cleanup()
    {
        _statusTimer.Stop();
        _gamepad.ButtonPressed -= OnButtonPressed;
        _gamepad.ControllerKindChanged -= OnControllerKindChanged;
        _webView.Dispose();
        _closed.TrySetResult();
    }
}
