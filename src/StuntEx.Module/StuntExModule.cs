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
        "Spiele das originale Stunts mit Cockpit, Gangschaltung und Streckeneditor.",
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
        var archivePath = Path.Combine(environment.DataDirectory, "stunts11.zip");
        IResult Home(HttpContext http)
        {
            http.Response.Headers.CacheControl = "no-store";
            if (http.Request.Query["classic"] != "1" && File.Exists(archivePath))
            {
                return Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/hd?server=1");
            }
            return Page(http, "StuntEx.index.html");
        }

        game.MapGet("/", (HttpContext http) =>
        {
            if (!http.Request.Path.Value!.EndsWith('/'))
            {
                return Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/" + http.Request.QueryString);
            }

            return Home(http);
        });
        game.MapGet("/index.html", Home);
        game.MapGet("/server/stunts11.zip", (HttpContext http) =>
        {
            http.Response.Headers.CacheControl = "private, no-store";
            try
            {
                return Results.File(File.OpenRead(archivePath), "application/zip");
            }
            catch (FileNotFoundException) { return Results.NotFound(); }
            catch (DirectoryNotFoundException) { return Results.NotFound(); }
        });
        game.MapGet("/fahren", (HttpContext http) =>
            Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/" + http.Request.QueryString));
        game.MapGet("/hd", (HttpContext http) => Subpage(http, environment, "hd", "StuntEx.hd.html"));
        game.MapGet("/kupfergrat", (HttpContext http) => Subpage(http, environment, "kupfergrat", "StuntEx.race.html"));
    }

    private static IResult Subpage(HttpContext http, GameEnvironment environment, string path, string resource)
    {
        if (http.Request.Path.Value!.EndsWith('/'))
        {
            return Results.LocalRedirect(http.Request.PathBase + environment.BasePath + "/" + path + http.Request.QueryString);
        }
        return Page(http, resource);
    }

    private static IResult Page(HttpContext http, string resource)
    {
        var index = typeof(StuntExModule).Assembly.GetManifestResourceStream(resource)!;
        http.Response.Headers.CacheControl = "no-cache";
        return Results.Stream(index, "text/html; charset=utf-8");
    }

    // The local game keeps its player files and replays in the browser.
    public Task StartAsync(IServiceProvider services, CancellationToken ct) => Task.CompletedTask;
    public Task<GameStats> StatsAsync(IServiceProvider services, CancellationToken ct) => Task.FromResult(new GameStats(0, 0));
    public Task<GameProfile?> ProfileAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.FromResult<GameProfile?>(null);
    public Task AccountDeletedAsync(IServiceProvider services, long accountId, CancellationToken ct) => Task.CompletedTask;
}
