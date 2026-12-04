using MatGame.Sdk;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace StuntEx;

public sealed class StuntExModule : IGameModule
{
    public GameInfo Info { get; } = new(
        "stuntex",
        "StuntEx",
        "Fahre deine eigene DOS-Version von Stunts 1.1 im Browser und baue Strecken mit Sprüngen und Loopings.",
        typeof(StuntExModule).Assembly.GetName().Version!.ToString(3),
        Protocol: 1,
        MinClient: null,
        Accent: "#ed723c",
        Cover: "portal/cover.svg",
        Icon: "portal/icon.svg");

    public IReadOnlyList<AdminLink> Admin => [];

    public void AddServices(IServiceCollection services, GameEnvironment environment) { }

    public void MapGame(IEndpointRouteBuilder game, GameEnvironment environment)
    {
        game.MapGet("/", (HttpContext http) =>
        {
            if (!http.Request.Path.Value!.EndsWith('/'))
            {
                return Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/" + http.Request.QueryString);
            }

            return Index(http);
        });
        game.MapGet("/index.html", Index);
    }

    private static IResult Index(HttpContext http)
    {
        var index = typeof(StuntExModule).Assembly.GetManifestResourceStream("StuntEx.index.html")!;
        http.Response.Headers.CacheControl = "no-cache";
        return Results.Stream(index, "text/html; charset=utf-8");
    }

    // The local game keeps its player files and replays in the browser.
    public Task StartAsync(IServiceProvider services, CancellationToken ct) => Task.CompletedTask;
    public Task<GameStats> StatsAsync(IServiceProvider services, CancellationToken ct) => Task.FromResult(new GameStats(0, 0));
    public Task<GameProfile?> ProfileAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.FromResult<GameProfile?>(null);
    public Task AccountDeletedAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.CompletedTask;
}
