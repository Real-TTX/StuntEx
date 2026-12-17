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
        "Fahre gegen bis zu vier Gegner gleichzeitig. Wähle für jeden eins von acht Autos und baue eigene Strecken mit Loopings, Schrauben und Sprüngen.",
        typeof(StuntExModule).Assembly.GetName().Version!.ToString(3),
        Protocol: 1,
        MinClient: null,
        Accent: "#ed723c",
        Cover: "portal/garage.webp",
        Icon: "portal/icon.svg");

    public IReadOnlyList<AdminLink> Admin => [];

    public void AddServices(IServiceCollection services, GameEnvironment environment) { }

    public void MapGame(IEndpointRouteBuilder game, GameEnvironment environment)
    {
        game.MapGet("/", (HttpContext http) =>
            http.Request.Path.Value!.EndsWith('/')
                ? Page(http, "StuntEx.index.html")
                : Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/" + http.Request.QueryString));
        game.MapGet("/index.html", (HttpContext http) => Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/"));
        game.MapGet("/hd", (HttpContext http) => Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/"));
        game.MapGet("/kupfergrat", (HttpContext http) => Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/fahren"));
        MapPage("/fahren", "StuntEx.race.html");
        MapPage("/editor", "StuntEx.editor.html");

        void MapPage(string path, string resource)
        {
            game.MapGet(path, (HttpContext http) =>
                http.Request.Path.Value!.EndsWith('/')
                    ? Results.LocalRedirect(http.Request.PathBase + environment.BasePath + path + http.Request.QueryString)
                    : Page(http, resource));
        }
    }

    private static IResult Page(HttpContext http, string resource)
    {
        var index = typeof(StuntExModule).Assembly.GetManifestResourceStream(resource)!;
        http.Response.Headers.CacheControl = "no-cache";
        return Results.Stream(index, "text/html; charset=utf-8");
    }

    // Track designs and personal bests belong to the local player.
    public Task StartAsync(IServiceProvider services, CancellationToken ct) => Task.CompletedTask;
    public Task<GameStats> StatsAsync(IServiceProvider services, CancellationToken ct) => Task.FromResult(new GameStats(0, 0));
    public Task<GameProfile?> ProfileAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.FromResult<GameProfile?>(null);
    public Task AccountDeletedAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.CompletedTask;
}
