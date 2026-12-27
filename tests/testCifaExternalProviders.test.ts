jest.mock('server-only',()=>({}),{virtual:true});
import axios from "axios";
import { getDenueData } from "../src/lib/osintActions";
import { searchOverpass } from "../src/utils/urbanProviders";

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock("google-auth-library", () => ({
  GoogleAuth: jest.fn().mockImplementation(() => ({
    getClient: jest.fn().mockResolvedValue({
      getAccessToken: jest.fn().mockResolvedValue({ token: "test-oauth-token" }),
    }),
  })),
}));

const mockedPost = axios.post as jest.MockedFunction<typeof axios.post>;
const originalDenueToken = process.env.INEGI_DENUE_TOKEN;
const originalDiscovery = {
  project: process.env.PGP_DISCOVERY_PROJECT_ID,
  location: process.env.PGP_DISCOVERY_LOCATION,
  engine: process.env.PGP_DISCOVERY_ENGINE_ID,
  servingConfig: process.env.PGP_DISCOVERY_SERVING_CONFIG,
  gcpProject: process.env.GCP_PROJECT_ID,
};
const originalProviderEnv = {
  youtube: process.env.YOUTUBE_API_KEY,
  legacyYoutube: process.env.YPU_TUBE_API_KEY,
  redditUserAgent: process.env.REDDIT_USER_AGENT,
  pgpRedditUserAgent: process.env.PGP_REDDIT_USER_AGENT,
  redditBearer: process.env.REDDIT_BEARER_TOKEN,
  pgpRedditBearer: process.env.PGP_REDDIT_BEARER_TOKEN,
  telegramToken: process.env.PGP_TELEGRAM_BOT_TOKEN,
  telegramTokenAlias: process.env.TELEGRAM_BOT_TOKEN,
  xBearer: process.env.PGP_X_BEARER_TOKEN,
  xBearerAlias: process.env.X_BEARER_TOKEN,
  twitterBearerAlias: process.env.TWITTER_BEARER_TOKEN,
  xOauth1AccessToken: process.env.PGP_X_ACCESS_TOKEN,
  mapsKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
  serpApiKey: process.env.PGP_SERPAPI_API_KEY,
};

function fetchResponse(status:number,data:unknown):Response{return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}

function networkError(code: string) {
  return Object.assign(new Error("secret token Authorization private key DATABASE_URL"), { code });
}

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

function mockTelegramLongPolling(getMock: jest.Mock, updates: unknown[]) {
  getMock
    .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { id: 1, username: "test_bot" } } })
    .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { url: "", pending_update_count: 0 } } })
    .mockResolvedValueOnce({ status: 200, data: { ok: true, result: updates } });
}

function mockTelegramWebhookInfo(getMock: jest.Mock, webhookInfo: unknown) {
  getMock
    .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { id: 1, username: "test_bot" } } })
    .mockResolvedValueOnce({ status: 200, data: { ok: true, result: webhookInfo } });
}

const denueRecord = {
  CLEE: "01001721112000684",
  Id: "9321560",
  Nombre: "Establecimiento observado",
  Razon_social: "",
  Clase_actividad: "Comercio",
  Estrato: "0 a 5 personas",
  Tipo_vialidad: "CALLE",
  Calle: "Vialidad observada",
  Num_Exterior: "1",
  Num_Interior: "",
  Colonia: "Zona observada",
  CP: "20000",
  Ubicacion: "AGUASCALIENTES, Aguascalientes, AGUASCALIENTES",
  Telefono: "",
  Correo_e: "",
  Sitio_internet: "",
  Tipo: "Fijo",
  Longitud: "-102.292",
  Latitud: "21.886",
  CentroComercial: "",
  TipoCentroComercial: "",
  NumLocal: "",
};

afterAll(() => {
  restoreEnv("INEGI_DENUE_TOKEN", originalDenueToken);
  restoreEnv("PGP_DISCOVERY_PROJECT_ID", originalDiscovery.project);
  restoreEnv("PGP_DISCOVERY_LOCATION", originalDiscovery.location);
  restoreEnv("PGP_DISCOVERY_ENGINE_ID", originalDiscovery.engine);
  restoreEnv("PGP_DISCOVERY_SERVING_CONFIG", originalDiscovery.servingConfig);
  restoreEnv("GCP_PROJECT_ID", originalDiscovery.gcpProject);
  restoreEnv("YOUTUBE_API_KEY", originalProviderEnv.youtube);
  restoreEnv("YPU_TUBE_API_KEY", originalProviderEnv.legacyYoutube);
  restoreEnv("REDDIT_USER_AGENT", originalProviderEnv.redditUserAgent);
  restoreEnv("PGP_REDDIT_USER_AGENT", originalProviderEnv.pgpRedditUserAgent);
  restoreEnv("REDDIT_BEARER_TOKEN", originalProviderEnv.redditBearer);
  restoreEnv("PGP_REDDIT_BEARER_TOKEN", originalProviderEnv.pgpRedditBearer);
  restoreEnv("PGP_TELEGRAM_BOT_TOKEN", originalProviderEnv.telegramToken);
  restoreEnv("TELEGRAM_BOT_TOKEN", originalProviderEnv.telegramTokenAlias);
  restoreEnv("PGP_X_BEARER_TOKEN", originalProviderEnv.xBearer);
  restoreEnv("X_BEARER_TOKEN", originalProviderEnv.xBearerAlias);
  restoreEnv("TWITTER_BEARER_TOKEN", originalProviderEnv.twitterBearerAlias);
  restoreEnv("PGP_X_ACCESS_TOKEN", originalProviderEnv.xOauth1AccessToken);
  restoreEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", originalProviderEnv.mapsKey);
  restoreEnv("PGP_SERPAPI_API_KEY", originalProviderEnv.serpApiKey);
});

describe("DENUE productive contract", () => {
  beforeEach(() => {
    process.env.INEGI_DENUE_TOKEN = "test-denue-token";
    jest.restoreAllMocks();
  });

  test("real-shaped response with POIs is observed acquisition data", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(fetchResponse(200, [denueRecord]) as Response);

    const result = await getDenueData(21.886, -102.292);
    expect(result).toMatchObject({ exito: true, denueStatus: "SUCCESS", total: 1 });
    expect(result.epistemicIntegrity).toMatchObject({ acquisitionMode: "OBSERVED", acquisitionStatus: "ACQUIRED", isSimulated: false });
  });

  test("valid empty response is NO_DATA", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(fetchResponse(200, []) as Response);
    const result = await getDenueData(21.886, -102.292);
    expect(result).toMatchObject({ exito: true, denueStatus: "EMPTY", total: 0 });
    expect(result.epistemicIntegrity.acquisitionStatus).toBe("NO_DATA");
  });

  test("HTTP 200 object or malformed array remains INVALID_RESPONSE and never becomes NO_DATA", async () => {
    jest.spyOn(global, "fetch")
      .mockResolvedValueOnce(fetchResponse(200, { message: "provider message" }) as Response)
      .mockResolvedValueOnce(fetchResponse(200, ["not-a-record"]) as Response);

    const objectResult = await getDenueData(21.886, -102.292);
    const malformedArrayResult = await getDenueData(21.886, -102.292);

    expect(objectResult).toMatchObject({
      exito: false,
      denueStatus: "INVALID_RESPONSE",
      sanitizedFailureReason: "INVALID_RESPONSE",
    });
    expect(malformedArrayResult).toMatchObject({
      exito: false,
      denueStatus: "INVALID_RESPONSE",
      sanitizedFailureReason: "INVALID_RESPONSE",
    });
    expect(JSON.stringify([objectResult, malformedArrayResult])).not.toContain("provider message");
  });

  test("missing token is NOT_CONFIGURED without issuing a request", async () => {
    delete process.env.INEGI_DENUE_TOKEN;
    const fetchSpy = jest.spyOn(global, "fetch");
    const result = await getDenueData(21.886, -102.292);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result).toMatchObject({ denueStatus: "NOT_CONFIGURED", sanitizedFailureReason: "NOT_CONFIGURED" });
  });

  test.each([
    [401, "AUTH_FAILED"],
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("HTTP %s remains FAILED with sanitized cause %s", async (status, reason) => {
    jest.spyOn(global, "fetch").mockResolvedValue(fetchResponse(status as number, { sensitive: "must-not-leak" }) as Response);
    const result = await getDenueData(21.886, -102.292);
    expect(result).toMatchObject({ exito: false, sanitizedFailureReason: reason, httpStatus: status });
    expect(result.epistemicIntegrity.acquisitionStatus).toBe("FAILED");
    expect(JSON.stringify(result)).not.toContain("must-not-leak");
  });

  test("TLS/network error is FAILED and redacted", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(networkError("UNABLE_TO_VERIFY_LEAF_SIGNATURE"));
    const result = await getDenueData(21.886, -102.292);
    expect(result).toMatchObject({
      exito: false,
      sanitizedFailureReason: "TLS_CERTIFICATE_ERROR",
      providerErrorCode: "TLS_CERTIFICATE_ERROR",
      nativeErrorCode: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
    });
    expect(JSON.stringify(result)).not.toMatch(/secret token|Authorization|private key|DATABASE_URL/);
  });
});

describe("OpenStreetMap Overpass productive contract", () => {
  beforeEach(() => mockedPost.mockReset());

  test("elements are acquired and an empty elements array remains NO_DATA-compatible", async () => {
    mockedPost.mockResolvedValueOnce({ data: { elements: [{ id: 1 }] } } as any);
    await expect(searchOverpass(21.886, -102.292)).resolves.toEqual([{ id: 1 }]);
    const [url, body, config] = mockedPost.mock.calls[0] as any[];
    expect(url).toContain("/api/interpreter");
    expect(new URLSearchParams(body).get("data")).toContain("out center;");
    expect(config.headers).toMatchObject({
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    });
    mockedPost.mockResolvedValueOnce({ data: { elements: [] } } as any);
    await expect(searchOverpass(21.886, -102.292)).resolves.toEqual([]);
  });

  test("HTTP 406 remains HTTP_ERROR and is not retried as a transient failure", async () => {
    mockedPost.mockRejectedValueOnce({ code: "ERR_BAD_REQUEST", response: { status: 406 } });
    await expect(searchOverpass(21.886, -102.292)).rejects.toMatchObject({
      failure: { reason: "HTTP_ERROR", httpStatus: 406, nativeErrorCode: "ERR_BAD_REQUEST" },
    });
    expect(mockedPost).toHaveBeenCalledTimes(1);
  });

  test.each([
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("HTTP %s tries one alternate then remains %s", async (status, reason) => {
    mockedPost.mockRejectedValueOnce({ response: { status } }).mockRejectedValueOnce({ response: { status } });
    await expect(searchOverpass(21.886, -102.292)).rejects.toMatchObject({ failure: { reason } });
    expect(mockedPost).toHaveBeenCalledTimes(2);
  });

  test("network failure tries at most one alternate and remains sanitized", async () => {
    mockedPost.mockRejectedValueOnce(networkError("ECONNRESET")).mockRejectedValueOnce(networkError("ECONNRESET"));
    await expect(searchOverpass(21.886, -102.292)).rejects.toMatchObject({
      failure: { reason: "NETWORK_ERROR", technicalCode: "CONNECTION_RESET" },
    });
    expect(mockedPost).toHaveBeenCalledTimes(2);
  });

  test("one controlled alternate can recover a transient primary failure", async () => {
    mockedPost
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockResolvedValueOnce({ data: { elements: [{ id: 2 }] } } as any);
    await expect(searchOverpass(21.886, -102.292)).resolves.toEqual([{ id: 2 }]);
    expect(mockedPost).toHaveBeenCalledTimes(2);
  });

  test("TLS evidence in a nested native cause is preserved and tries only one alternate", async () => {
    const tlsError = Object.assign(new Error("sensitive transport detail"), {
      code: "ERR_NETWORK",
      cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE", name: "Error" },
    });
    mockedPost.mockRejectedValueOnce(tlsError).mockRejectedValueOnce(tlsError);

    await expect(searchOverpass(21.886, -102.292)).rejects.toMatchObject({
      failure: {
        reason: "TLS_CERTIFICATE_ERROR",
        nativeErrorCode: "ERR_NETWORK",
        nativeCauseCode: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      },
    });
    expect(mockedPost).toHaveBeenCalledTimes(2);
  });
});

describe("Google Discovery Engine productive contract", () => {
  beforeEach(() => {
    jest.resetModules();
    mockedPost.mockReset();
    process.env.PGP_DISCOVERY_PROJECT_ID = "test-project";
    process.env.PGP_DISCOVERY_LOCATION = "global";
    process.env.PGP_DISCOVERY_ENGINE_ID = "cifa-enterprise-engine";
    process.env.PGP_DISCOVERY_SERVING_CONFIG = "default_search";
    delete process.env.GCP_PROJECT_ID;
  });

  async function search() {
    const module = await import("../src/utils/socialProviders");
    return module.buscarEnWebOSINT("Aguascalientes seguridad");
  }

  test("real REST-shaped results are preserved as observed search results", async () => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({
      status: 200,
      data: {
        totalSize: 1,
        attributionToken: "test-attribution-token",
        nextPageToken: "test-next-page-token",
        summary: {
          summaryText: "Resumen generativo del proveedor",
          summarySkippedReasons: [],
        },
        queryExpansionInfo: {
          expandedQuery: true,
          pinnedResultCount: 0,
        },
        semanticState: "ENABLED",
        results: [{
          rankSignals: { score: 0.91 },
          retrievalSignals: { semanticState: "ENABLED" },
          document: {
            id: "doc-1",
            name: "projects/test-project/locations/global/collections/default_collection/dataStores/cifa-trial-content/branches/0/documents/doc-1",
            derivedStructData: {
              title: "Resultado",
              link: "https://example.test/result",
              snippets: [{ snippet: "Resumen" }],
              extractive_answers: [{ content: "Evidencia extractiva observada", pageNumber: 2 }],
            },
          },
        }],
      },
    });
    const result = await search();
    expect(result.resultadosWeb).toEqual([expect.objectContaining({
      id: "doc-1",
      title: "Resultado",
      snippet: "Resumen",
      extractiveAnswers: [{ content: "Evidencia extractiva observada", pageNumber: 2 }],
      extractive_answers: [{ content: "Evidencia extractiva observada", pageNumber: 2 }],
      rankSignals: { score: 0.91 },
      retrievalSignals: { semanticState: "ENABLED" },
      provenance: expect.objectContaining({
        project: "test-project",
        location: "global",
        engine: "cifa-enterprise-engine",
        servingConfig: "default_search",
        query: "Aguascalientes seguridad",
        sourceUrl: "https://example.test/result",
      }),
    })]);
    expect(result.resultadosWeb[0]).not.toHaveProperty("summary");
    expect(result.resultadosWeb[0]).not.toHaveProperty("semanticState");
    expect(result.discoveryMetadata).toEqual({
      semanticState: "ENABLED",
      summary: {
        summaryText: "Resumen generativo del proveedor",
        summarySkippedReasons: [],
      },
      totalSize: 1,
      attributionToken: "test-attribution-token",
      nextPageToken: "test-next-page-token",
      queryExpansionInfo: {
        expandedQuery: true,
        pinnedResultCount: 0,
      },
      summaryEpistemicIntegrity: {
        providerId: "GOOGLE_DISCOVERY_ENGINE",
        acquisitionMode: "AI_GENERATED",
        semanticRole: "SYNTHESIS",
        isSimulated: false,
      },
    });
    const [url, payload] = (dynamicAxios.post as jest.Mock).mock.calls[0];
    expect(url).toBe("https://discoveryengine.googleapis.com/v1/projects/test-project/locations/global/collections/default_collection/engines/cifa-enterprise-engine/servingConfigs/default_search:search");
    expect(payload.contentSearchSpec).toEqual({
      summarySpec: { summaryResultCount: 3 },
      extractiveContentSpec: { maxExtractiveAnswerCount: 1 },
    });
    expect(payload.contentSearchSpec).not.toHaveProperty("summaryResultCount");
  });

  test("serving config env var is reflected in the productive Search URL", async () => {
    process.env.PGP_DISCOVERY_SERVING_CONFIG = "custom_search";
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({ status: 200, data: { results: [] } });

    await search();

    const [url] = (dynamicAxios.post as jest.Mock).mock.calls[0];
    expect(url).toBe("https://discoveryengine.googleapis.com/v1/projects/test-project/locations/global/collections/default_collection/engines/cifa-enterprise-engine/servingConfigs/custom_search:search");
  });

  test("zero provider results remains an empty observed result", async () => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({ status: 200, data: { results: [] } });
    await expect(search()).resolves.toMatchObject({ resultadosWeb: [] });
  });

  test("missing results is a valid no-data response and preserves top-level metadata", async () => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({
      status: 200,
      data: {
        attributionToken: "token",
        queryExpansionInfo: {},
        semanticState: "DISABLED",
        summary: { summaryText: "No se encontraron resultados relevantes" },
      },
    });

    await expect(search()).resolves.toMatchObject({
      resultadosWeb: [],
      analisisInteligencia: null,
      discoveryMetadata: {
        attributionToken: "token",
        queryExpansionInfo: {},
        semanticState: "DISABLED",
        summary: { summaryText: "No se encontraron resultados relevantes" },
      },
    });
  });

  test("present results with an unexpected type remains INVALID_RESPONSE", async () => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({
      status: 200,
      data: { results: "invalid" },
    });

    await expect(search()).rejects.toMatchObject({
      failure: { reason: "INVALID_RESPONSE" },
    });
  });

  test.each([
    [401, "AUTH_FAILED"],
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("HTTP %s throws a sanitized %s failure", async (status, reason) => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockResolvedValueOnce({ status, data: { error: { message: "secret response body" } } });
    await expect(search()).rejects.toMatchObject({ failure: { reason, httpStatus: status } });
  });

  test("configuration absence returns no provider output", async () => {
    delete process.env.PGP_DISCOVERY_ENGINE_ID;
    const result = await search();
    expect(result).toEqual({ resultadosWeb: [], analisisInteligencia: null });
  });

  test("network/TLS failure remains FAILED-compatible and redacted", async () => {
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.post as jest.Mock).mockRejectedValueOnce(networkError("UNABLE_TO_VERIFY_LEAF_SIGNATURE"));
    let failure: unknown;
    try {
      await search();
    } catch (error) {
      failure = error;
    }
    expect(failure).toMatchObject({
      name: "ExternalProviderError",
      failure: {
        reason: "TLS_CERTIFICATE_ERROR",
        technicalCode: "TLS_CERTIFICATE_ERROR",
        nativeErrorCode: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      },
    });
    expect(JSON.stringify((failure as any).failure)).not.toMatch(/secret token|Authorization|private key|DATABASE_URL/);
  });

  test("OAuth TLS failure preserves native evidence and prevents Discovery search", async () => {
    const googleAuthMock = jest.requireMock("google-auth-library").GoogleAuth as jest.Mock;
    googleAuthMock.mockImplementationOnce(() => ({
      getClient: jest.fn().mockResolvedValue({
        getAccessToken: jest.fn().mockRejectedValue(Object.assign(new Error("secret credential detail"), {
          code: "ERR_NETWORK",
          cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE", name: "Error" },
        })),
      }),
    }));

    await expect(search()).rejects.toMatchObject({
      failure: {
        reason: "TLS_CERTIFICATE_ERROR",
        nativeErrorCode: "ERR_NETWORK",
        nativeCauseCode: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      },
    });
    const dynamicAxios = (await import("axios")).default;
    expect(dynamicAxios.post).not.toHaveBeenCalled();
  });
});

describe("CIFA external provider readiness and failure semantics", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
    (axios.get as jest.Mock).mockReset();
    (axios.post as jest.Mock).mockReset();
  });

  test("Reddit OAuth search operates with bearer, institutional User-Agent and valid empty data", async () => {
    delete process.env.REDDIT_USER_AGENT;
    delete process.env.PGP_REDDIT_USER_AGENT;
    process.env.PGP_REDDIT_BEARER_TOKEN = "test-reddit-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { data: { children: [] } } });
    const { searchReddit } = await import("../src/utils/socialProviders");

    await expect(searchReddit("Aguascalientes")).resolves.toEqual([]);
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][0]).toContain("https://oauth.reddit.com/search");
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][1].headers["User-Agent"]).toBe("PERFILADOR-REMOTO-SSPE-CEIPOL/1.0");
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][1].headers.Authorization).toBe("Bearer test-reddit-token");
  });

  test.each([
    [401, "AUTH_FAILED"],
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
  ])("Reddit HTTP %s preserves %s instead of returning NO_DATA", async (status, reason) => {
    process.env.PGP_REDDIT_BEARER_TOKEN = "invalid-test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockRejectedValueOnce({ response: { status } });
    const { searchReddit } = await import("../src/utils/socialProviders");

    await expect(searchReddit("Aguascalientes")).rejects.toMatchObject({
      failure: { reason, httpStatus: status },
    });
  });

  test("Reddit rejects malformed OAuth response schema", async () => {
    process.env.PGP_REDDIT_BEARER_TOKEN = "test-reddit-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { data: { children: "invalid" } } });
    const { searchReddit } = await import("../src/utils/socialProviders");

    await expect(searchReddit("Aguascalientes")).rejects.toMatchObject({ failure: { reason: "INVALID_RESPONSE" } });
  });

  test("Reddit without OAuth credentials does not issue a provider request", async () => {
    delete process.env.REDDIT_BEARER_TOKEN;
    delete process.env.PGP_REDDIT_BEARER_TOKEN;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const { searchReddit } = await import("../src/utils/socialProviders");

    await expect(searchReddit("Aguascalientes")).resolves.toEqual([]);
    expect(dynamicAxios.get).not.toHaveBeenCalled();
  });

  test("X recent search uses only an explicit Bearer token", async () => {
    process.env.PGP_X_BEARER_TOKEN = "test-x-bearer";
    delete process.env.X_BEARER_TOKEN;
    delete process.env.TWITTER_BEARER_TOKEN;
    delete process.env.PGP_X_ACCESS_TOKEN;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const created_at = new Date().toISOString();
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { data: [{ id: "1", text: "Reporte", author_id: "2", created_at }] } });
    const { searchX } = await import("../src/utils/socialProviders");

    await expect(searchX("Aguascalientes robo")).resolves.toMatchObject([{ id: "1", text: "Reporte", author_id: "2", created_at, reviewStatus: "PENDING_REVIEW", sourceUrl: "https://x.com/i/web/status/1" }]);
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][0]).toBe("https://api.x.com/2/tweets/search/recent");
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][1]).toMatchObject({
      headers: { Authorization: "Bearer test-x-bearer" },
      params: { query: "Aguascalientes robo", max_results: 10 },
    });
  });

  test("X never reinterprets an OAuth 1.0a access token as Bearer", async () => {
    delete process.env.PGP_X_BEARER_TOKEN;
    delete process.env.X_BEARER_TOKEN;
    delete process.env.TWITTER_BEARER_TOKEN;
    process.env.PGP_X_ACCESS_TOKEN = "oauth1-user-access-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const { searchX } = await import("../src/utils/socialProviders");

    await expect(searchX("Aguascalientes")).resolves.toEqual([]);
    expect(dynamicAxios.get).not.toHaveBeenCalled();
  });

  test.each([
    [401, "AUTH_FAILED"],
    [402, "ACCESS_RESTRICTED"],
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("X HTTP %s remains %s", async (status, reason) => {
    const token = "test-x-bearer-secret";
    process.env.PGP_X_BEARER_TOKEN = token;
    delete process.env.X_BEARER_TOKEN;
    delete process.env.TWITTER_BEARER_TOKEN;
    delete process.env.PGP_X_ACCESS_TOKEN;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockRejectedValueOnce({
      code: "ERR_BAD_RESPONSE",
      config: { headers: { Authorization: `Bearer ${token}` } },
      response: {
        status,
        headers: { authorization: `Bearer ${token}` },
        data: { errors: [{ code: status, message: `Authorization: Bearer ${token} rejected` }] },
      },
    });
    const { searchX } = await import("../src/utils/socialProviders");

    const failure = await searchX("Aguascalientes").catch((error) => error.failure);
    expect(failure).toMatchObject({
      reason,
      httpStatus: status,
      technicalCode: `X_RECENT_SEARCH_${status}`,
      nativeErrorCode: String(status),
    });
    expect(failure.providerDescription).toBe("[REDACTED_CREDENTIAL] rejected");
    const observableOutput = JSON.stringify({ failure, logs: errorSpy.mock.calls });
    expect(observableOutput).not.toContain(token);
    expect(observableOutput).not.toMatch(/Authorization/i);
  });

  test.each([
    ["ECONNABORTED", "TIMEOUT", "REQUEST_TIMEOUT"],
    ["ECONNRESET", "NETWORK_ERROR", "CONNECTION_RESET"],
  ])("X network code %s remains %s with safe diagnostics", async (code, reason, technicalCode) => {
    const token = "test-x-bearer-secret";
    process.env.PGP_X_BEARER_TOKEN = token;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockRejectedValueOnce(networkError(code));
    const { searchX } = await import("../src/utils/socialProviders");

    const failure = await searchX("Aguascalientes").catch((error) => error.failure);
    expect(failure).toMatchObject({ reason, technicalCode, nativeErrorCode: code });
    const observableOutput = JSON.stringify({ failure, logs: errorSpy.mock.calls });
    expect(observableOutput).not.toContain(token);
    expect(observableOutput).not.toMatch(/Authorization|private key|DATABASE_URL/i);
  });

  test("X invalid response remains INVALID_RESPONSE with safe diagnostics", async () => {
    const token = "test-x-bearer-secret";
    process.env.PGP_X_BEARER_TOKEN = token;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { data: "invalid" } });
    const { searchX } = await import("../src/utils/socialProviders");

    const failure = await searchX("Aguascalientes").catch((error) => error.failure);
    expect(failure).toMatchObject({ reason: "INVALID_RESPONSE", technicalCode: "INVALID_RESPONSE_SCHEMA" });
    const observableOutput = JSON.stringify({ failure, logs: errorSpy.mock.calls });
    expect(observableOutput).not.toContain(token);
    expect(observableOutput).not.toMatch(/Authorization/i);
  });

  test("Telegram matches OR terms only within updates delivered to the configured bot", async () => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    delete process.env.TELEGRAM_BOT_TOKEN;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    mockTelegramLongPolling(dynamicAxios.get as jest.Mock, [
      {update_id:1,message:{message_id:1,text:"Reporte de robo",date:1,chat:{id:-100123,type:"channel",title:"Canal A"}}},
      {update_id:2,channel_post:{message_id:2,text:"Sin novedad",date:1,chat:{id:-100124,type:"channel",title:"Canal B"}}},
    ]);
    const { inspectTelegramBotRuntime, searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("Aguascalientes operativo OR robo OR detención")).resolves.toEqual([
      expect.objectContaining({ texto: "Reporte de robo", chat: "Canal A" }),
    ]);
    expect(dynamicAxios.get).toHaveBeenCalledTimes(3);
    expect((dynamicAxios.get as jest.Mock).mock.calls.map((call) => call[0].split("/").pop())).toEqual([
      "getMe",
      "getWebhookInfo",
      "getUpdates",
    ]);

    (dynamicAxios.get as jest.Mock).mockReset();
    (dynamicAxios.get as jest.Mock)
      .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { id: 1 } } })
      .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { url: "" } } });
    await expect(inspectTelegramBotRuntime()).resolves.toEqual({
      botTokenStatus: "BOT_TOKEN_VALID",
      webhookStatus: "WEBHOOK_INACTIVE",
      longPollingStatus: "LONG_POLLING_AVAILABLE",
      webhookOwnership: "WEBHOOK_OWNER_UNKNOWN",
      webhookActive: false,
    });
  });

  test("Telegram valid updates without matches remain NO_DATA-compatible", async () => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    mockTelegramLongPolling(dynamicAxios.get as jest.Mock, [
      { message: { text: "Sin novedad", date: 1, chat: { title: "Canal A" } } },
    ]);
    const { searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("robo OR detención")).resolves.toEqual([]);
  });

  test("Telegram exposes only safe observed metadata for an active webhook", async () => {
    const token = "123456:test-secret-token";
    const webhookUrl = `https://hooks.example.com/private/${token}/telegram?secret=hidden#fragment`;
    process.env.PGP_TELEGRAM_BOT_TOKEN = token;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => undefined);
    mockTelegramWebhookInfo(dynamicAxios.get as jest.Mock, {
      url: webhookUrl,
      pending_update_count: 7,
      has_custom_certificate: true,
      last_error_date: 1_725_000_000,
      last_error_message: `Delivery to ${webhookUrl} failed for ${token}`,
      max_connections: 40,
      allowed_updates: ["message", "channel_post"],
      ip_address: "192.0.2.10",
      secret_token: "must-not-escape",
      certificate: "must-not-escape",
    });
    const { inspectTelegramBotRuntime } = await import("../src/utils/socialProviders");

    const runtime = await inspectTelegramBotRuntime();
    expect(runtime).toEqual({
      botTokenStatus: "BOT_TOKEN_VALID",
      webhookStatus: "WEBHOOK_ACTIVE",
      longPollingStatus: "LONG_POLLING_BLOCKED",
      webhookOwnership: "WEBHOOK_OWNER_UNKNOWN",
      webhookActive: true,
      webhookHost: "hooks.example.com",
      protocol: "https",
      hostClassification: "EXTERNAL_UNKNOWN_HOST",
      pendingUpdateCount: 7,
      hasCustomCertificate: true,
      lastErrorDate: 1_725_000_000,
      lastErrorMessage: "Delivery to [REDACTED_URL] failed for [REDACTED]",
      maxConnections: 40,
      allowedUpdatesCount: 2,
    });
    expect((dynamicAxios.get as jest.Mock).mock.calls.map((call) => call[0].split("/").pop())).toEqual([
      "getMe",
      "getWebhookInfo",
    ]);
    const safeOutput = JSON.stringify({ runtime, logs: infoSpy.mock.calls });
    expect(safeOutput).not.toContain(token);
    expect(safeOutput).not.toContain(webhookUrl);
    expect(safeOutput).not.toContain("/private/");
    expect(safeOutput).not.toContain("?secret=");
    expect(safeOutput).not.toContain("must-not-escape");
  });

  test.each([
    ["https://perfil-remoto.vercel.app/api/telegram/private", "VERCEL_HOST", "Vercel"],
    ["https://ceipol.ngrok-free.app/telegram/private", "NGROK_HOST", "ngrok"],
    ["https://legacy.ngrok.io/bot/private", "NGROK_HOST", "ngrok"],
  ])("Telegram classifies webhook host %s without inferring ownership", async (url, hostClassification, probableHostingProvider) => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    mockTelegramWebhookInfo(dynamicAxios.get as jest.Mock, { url });
    const { inspectTelegramBotRuntime } = await import("../src/utils/socialProviders");

    await expect(inspectTelegramBotRuntime()).resolves.toMatchObject({
      webhookActive: true,
      webhookOwnership: "WEBHOOK_OWNER_UNKNOWN",
      hostClassification,
      probableHostingProvider,
    });
  });

  test("Telegram keeps ownership unknown when the active webhook URL is invalid", async () => {
    const invalidUrl = "not-a-valid-url/private?secret=hidden";
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => undefined);
    mockTelegramWebhookInfo(dynamicAxios.get as jest.Mock, { url: invalidUrl });
    const { inspectTelegramBotRuntime } = await import("../src/utils/socialProviders");

    const runtime = await inspectTelegramBotRuntime();
    expect(runtime).toMatchObject({
      webhookActive: true,
      webhookOwnership: "WEBHOOK_OWNER_UNKNOWN",
      webhookStatus: "WEBHOOK_ACTIVE",
    });
    expect(runtime).not.toHaveProperty("webhookHost");
    expect(runtime).not.toHaveProperty("protocol");
    expect(runtime).not.toHaveProperty("hostClassification");
    expect(JSON.stringify(infoSpy.mock.calls)).not.toContain(invalidUrl);
  });

  test("Telegram detects an active webhook before attempting long polling", async () => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    mockTelegramWebhookInfo(dynamicAxios.get as jest.Mock, { url: "https://webhook.invalid/secret" });
    const { searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("consulta")).rejects.toMatchObject({
      failure: { reason: "WEBHOOK_CONFLICT", technicalCode: "TELEGRAM_WEBHOOK_ACTIVE" },
    });
    expect(dynamicAxios.get).toHaveBeenCalledTimes(2);
    expect((dynamicAxios.get as jest.Mock).mock.calls.some((call) => String(call[0]).includes("deleteWebhook"))).toBe(false);
    expect((dynamicAxios.get as jest.Mock).mock.calls.some((call) => String(call[0]).includes("setWebhook"))).toBe(false);
  });

  test("Telegram getUpdates 409 preserves sanitized provider detail without leaking the token", async () => {
    const token = "123456:test-secret-token";
    process.env.PGP_TELEGRAM_BOT_TOKEN = token;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock)
      .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { id: 1 } } })
      .mockResolvedValueOnce({ status: 200, data: { ok: true, result: { url: "" } } })
      .mockResolvedValueOnce({
        status: 409,
        data: {
          ok: false,
          error_code: 409,
          description: `Conflict at https://api.telegram.org/bot${token}/getUpdates`,
        },
      });
    const { searchTelegram } = await import("../src/utils/socialProviders");

    const failure = await searchTelegram("consulta").catch((error) => error.failure);
    expect(failure).toMatchObject({
      reason: "WEBHOOK_CONFLICT",
      httpStatus: 409,
      nativeErrorCode: "409",
      technicalCode: "TELEGRAM_WEBHOOK_CONFLICT",
    });
    expect(failure.providerDescription).not.toContain(token);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(token);
  });

  test.each([
    [401, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("Telegram HTTP %s remains %s", async (status, reason) => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({
      status,
      data: { ok: false, error_code: status, description: "Sanitized provider detail" },
    });
    const { searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("consulta")).rejects.toMatchObject({
      failure: { reason, httpStatus: status, nativeErrorCode: String(status) },
    });
  });

  test.each([
    ["ECONNABORTED", "TIMEOUT"],
    ["ECONNRESET", "NETWORK_ERROR"],
  ])("Telegram network code %s remains %s", async (code, reason) => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockRejectedValueOnce(networkError(code));
    const { searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("consulta")).rejects.toMatchObject({ failure: { reason } });
  });

  test("Telegram rejects an invalid Bot API response", async () => {
    process.env.PGP_TELEGRAM_BOT_TOKEN = "test-token";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ status: 200, data: { ok: true, result: null } });
    const { searchTelegram } = await import("../src/utils/socialProviders");

    await expect(searchTelegram("consulta")).rejects.toMatchObject({ failure: { reason: "INVALID_RESPONSE" } });
  });

  test("Telegram without a bot token performs no provider request", async () => {
    delete process.env.PGP_TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_BOT_TOKEN;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const { inspectTelegramBotRuntime, searchTelegram } = await import("../src/utils/socialProviders");

    await expect(inspectTelegramBotRuntime()).resolves.toEqual({
      botTokenStatus: "BOT_TOKEN_MISSING",
      webhookStatus: "UNKNOWN",
      longPollingStatus: "NOT_CONFIGURED",
      webhookOwnership: "WEBHOOK_OWNER_UNKNOWN",
    });
    await expect(searchTelegram("consulta")).resolves.toEqual([]);
    expect(dynamicAxios.get).not.toHaveBeenCalled();
  });

  test("the canonical YouTube key is preferred when both names exist", async () => {
    process.env.YOUTUBE_API_KEY = "test-canonical-youtube-key";
    process.env.YPU_TUBE_API_KEY = "test-legacy-youtube-key";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { items: [] } });
    const { searchYouTubeOSINT } = await import("../src/utils/osintProviders");

    await expect(searchYouTubeOSINT("consulta")).resolves.toEqual([]);
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][1].params.key).toBe("test-canonical-youtube-key");
  });

  test("the legacy production YouTube key name is accepted by the productive adapter", async () => {
    delete process.env.YOUTUBE_API_KEY;
    process.env.YPU_TUBE_API_KEY = "test-legacy-youtube-key";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { items: [] } });
    const { searchYouTubeOSINT } = await import("../src/utils/osintProviders");

    await expect(searchYouTubeOSINT("consulta")).resolves.toEqual([]);
    expect((dynamicAxios.get as jest.Mock).mock.calls[0][1].params.key).toBe("test-legacy-youtube-key");
  });

  test("SerpAPI missing configuration performs no request", async () => {
    delete process.env.PGP_SERPAPI_API_KEY;
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    const { searchSerpAPI } = await import("../src/utils/osintProviders");

    await expect(searchSerpAPI("consulta")).resolves.toEqual([]);
    expect(dynamicAxios.get).not.toHaveBeenCalled();
  });

  test("SerpAPI valid empty results remain NO_DATA-compatible", async () => {
    process.env.PGP_SERPAPI_API_KEY = "test-serp-key";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockResolvedValueOnce({ data: { organic_results: [] } });
    const { searchSerpAPI } = await import("../src/utils/osintProviders");

    await expect(searchSerpAPI("consulta")).resolves.toEqual([]);
  });

  test.each([
    [401, "AUTH_FAILED"],
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("SerpAPI HTTP %s remains %s", async (status, reason) => {
    process.env.PGP_SERPAPI_API_KEY = "test-serp-key";
    jest.resetModules();
    const dynamicAxios = (await import("axios")).default;
    (dynamicAxios.get as jest.Mock).mockRejectedValueOnce({ response: { status } });
    const { searchSerpAPI } = await import("../src/utils/osintProviders");

    await expect(searchSerpAPI("consulta")).rejects.toMatchObject({ failure: { reason, httpStatus: status } });
  });

  test.each([
    [403, "AUTH_FAILED"],
    [429, "RATE_LIMITED"],
  ])("Google Places New HTTP %s remains a provider failure classified as %s", async (status, reason) => {
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = "test-maps-key";
    jest.resetModules();
    jest.restoreAllMocks();
    jest.spyOn(global,'fetch').mockResolvedValueOnce(fetchResponse(status as number,{error:{message:'do-not-expose'}}));
    const { searchGooglePlaces } = await import("../src/utils/urbanProviders");

    await expect(searchGooglePlaces(21.886, -102.292)).rejects.toMatchObject({ failure: { reason } });
  });

  test("Google Places New preserves real-shaped businesses and a valid empty response", async () => {
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY = "test-maps-key";
    jest.resetModules();
    jest.restoreAllMocks();
    const fetchSpy=jest.spyOn(global,'fetch').mockResolvedValueOnce(fetchResponse(200,{places:[{id:'place-1',displayName:{text:'Negocio sintético'},location:{latitude:21.886,longitude:-102.292}}]})).mockResolvedValueOnce(fetchResponse(200,{id:'place-1',reviews:[]})).mockResolvedValueOnce(fetchResponse(200,{}));
    const { searchGooglePlaces } = await import("../src/utils/urbanProviders");

    const places=await searchGooglePlaces(21.886,-102.292);expect(places[0]).toMatchObject({place_id:'place-1',name:'Negocio sintético',geometry:{location:{lat:21.886,lng:-102.292}},reviews:[],reviewRole:'UNVERIFIED_USER_GENERATED_CONTEXT'});
    expect(await searchGooglePlaces(21.886,-102.292)).toHaveLength(0);expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});
