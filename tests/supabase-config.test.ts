import { describe, expect, it } from "vitest";
import {
  nomeDoCookieDeSessao,
  urlSupabaseLoopback,
  usaProxySupabase,
} from "@/lib/supabase/config";

// Regressão: o browser passou a usar o proxy /supabase sempre que a URL é
// loopback, mas o nome fixo do cookie só seguia a flag. No e2e (URL
// 127.0.0.1 sem a flag) o browser gravava sb-localhost-auth-token, o
// middleware procurava sb-127-auth-token e todo login voltava pro /login.
describe("régua do proxy e do cookie de sessão", () => {
  it("reconhece loopback e só loopback", () => {
    expect(urlSupabaseLoopback("http://127.0.0.1:55321")).toBe(true);
    expect(urlSupabaseLoopback("http://localhost:54321")).toBe(true);
    expect(urlSupabaseLoopback("http://[::1]:54321")).toBe(true);
    expect(urlSupabaseLoopback("https://abcd.supabase.co")).toBe(false);
    expect(urlSupabaseLoopback("http://100.64.0.5:54321")).toBe(false);
    expect(urlSupabaseLoopback(undefined)).toBe(false);
    expect(urlSupabaseLoopback("não é url")).toBe(false);
  });

  it("URL loopback sem flag usa o proxy e o cookie fixo, como no e2e", () => {
    expect(usaProxySupabase(undefined, "http://127.0.0.1:55321")).toBe(true);
    expect(nomeDoCookieDeSessao(undefined, "http://127.0.0.1:55321")).toBe("realiza-auth");
  });

  it("flag explícita liga os dois mesmo com URL remota", () => {
    expect(usaProxySupabase("1", "http://100.64.0.5:54321")).toBe(true);
    expect(nomeDoCookieDeSessao("1", "http://100.64.0.5:54321")).toBe("realiza-auth");
  });

  it("produção mantém o nome padrão do @supabase/ssr", () => {
    expect(usaProxySupabase(undefined, "https://abcd.supabase.co")).toBe(false);
    expect(nomeDoCookieDeSessao(undefined, "https://abcd.supabase.co")).toBeUndefined();
  });
});
