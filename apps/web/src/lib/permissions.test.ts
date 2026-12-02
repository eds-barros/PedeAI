import { describe, expect, it } from "vitest";
import {
  CADASTROS_VISIBLE,
  canAccessPath,
  canManageUsers,
  hasPermission,
  isPublicPath,
  navItemsFor,
  permissionsForRole,
  UNRELEASED_MODULES_VISIBLE,
} from "@/lib/permissions";

describe("permissões", () => {
  it("esconde os módulos sem API nesta sprint e deixa usuários para quem pode ler", () => {
    expect(UNRELEASED_MODULES_VISIBLE).toBe(false);
    expect(navItemsFor("ADMIN").map((item) => item.href)).toEqual(["/", "/usuarios"]);
    expect(navItemsFor("GERENTE").map((item) => item.href)).toEqual(["/", "/usuarios"]);
    expect(navItemsFor("CAIXA").map((item) => item.href)).toEqual(["/"]);
    expect(navItemsFor("GARCOM").map((item) => item.href)).toEqual(["/"]);
    expect(navItemsFor("COZINHA").map((item) => item.href)).toEqual(["/"]);
  });

  it("usa a lista do GET /me e cai na matriz do papel se ela não vier", () => {
    expect(hasPermission(null, "usuarios:gerenciar", "ADMIN")).toBe(true);
    expect(hasPermission(null, "usuarios:gerenciar", "GERENTE")).toBe(false);
    expect(hasPermission(null, "usuarios:ler", "GERENTE")).toBe(true);
    expect(hasPermission(permissionsForRole("GERENTE"), "usuarios:gerenciar", "ADMIN")).toBe(false);
    expect(hasPermission(["usuarios:ler"], "usuarios:gerenciar", "ADMIN")).toBe(false);
    expect(canManageUsers("GERENTE")).toBe(false);
    expect(canManageUsers("ADMIN")).toBe(true);
  });

  it("bloqueia rotas de módulos escondidos e libera usuários e senha", () => {
    expect(canAccessPath("ADMIN", "/pdv")).toBe(false);
    expect(canAccessPath("COZINHA", "/kds")).toBe(false);
    expect(canAccessPath("CAIXA", "/usuarios")).toBe(false);
    expect(canAccessPath("GERENTE", "/usuarios")).toBe(true);
    expect(canAccessPath("CAIXA", "/conta/senha")).toBe(true);
    expect(canAccessPath("CAIXA", "/rota-inexistente")).toBe(true);
    expect(canAccessPath(null, "/")).toBe(false);
    expect(canAccessPath("CAIXA", "/pdv", ["pdv:operar"])).toBe(false);
  });

  it("trata login e redefinição como rotas públicas", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/redefinir-senha")).toBe(true);
    expect(isPublicPath("/usuarios")).toBe(false);
  });

  it("dá ao gerente todas as permissões menos editar empresa e gerenciar usuários", () => {
    const gerente = permissionsForRole("GERENTE");
    expect(gerente).not.toContain("usuarios:gerenciar");
    expect(gerente).not.toContain("empresa:editar");
    expect(gerente).toContain("usuarios:ler");
    expect(gerente).toContain("pdv:operar");
    expect(permissionsForRole("CAIXA")).toEqual([
      "empresa:ler",
      "produtos:ler",
      "mesas:ler",
      "clientes:ler",
      "clientes:gerenciar",
      "pagamentos:ler",
      "pedidos:ler",
      "pedidos:gerenciar",
      "pdv:operar",
      "caixa:operar",
    ]);
  });

  it("mostra a seção Cadastros conforme o papel quando a flag está ligada", () => {
    const visible = { cadastros: true as const };
    expect(CADASTROS_VISIBLE).toBe(false);
    expect(navItemsFor("ADMIN").some((item) => item.href.startsWith("/cadastros"))).toBe(false);
    expect(navItemsFor("ADMIN", null, visible).map((item) => item.href)).toEqual([
      "/",
      "/cadastros/categorias",
      "/cadastros/produtos",
      "/cadastros/areas",
      "/cadastros/clientes",
      "/cadastros/fornecedores",
      "/cadastros/formas-pagamento",
      "/cadastros/setores",
      "/usuarios",
    ]);
    expect(permissionsForRole("ADMIN")).toHaveLength(21);
    expect(navItemsFor("GERENTE", null, visible).map((item) => item.href)).toEqual(
      navItemsFor("ADMIN", null, visible).map((item) => item.href),
    );
    expect(navItemsFor("CAIXA", null, visible).map((item) => item.href)).toEqual([
      "/",
      "/cadastros/categorias",
      "/cadastros/produtos",
      "/cadastros/areas",
      "/cadastros/clientes",
      "/cadastros/formas-pagamento",
      "/cadastros/setores",
    ]);
    expect(navItemsFor("GARCOM", null, visible).map((item) => item.href)).toEqual([
      "/",
      "/cadastros/categorias",
      "/cadastros/produtos",
      "/cadastros/areas",
      "/cadastros/clientes",
      "/cadastros/setores",
    ]);
    expect(navItemsFor("COZINHA", null, visible).map((item) => item.href)).toEqual([
      "/",
      "/cadastros/categorias",
      "/cadastros/produtos",
      "/cadastros/setores",
    ]);
    expect(hasPermission(null, "produtos:gerenciar", "GERENTE")).toBe(true);
    expect(hasPermission(null, "produtos:gerenciar", "CAIXA")).toBe(false);
    expect(hasPermission(null, "clientes:gerenciar", "CAIXA")).toBe(true);
    expect(hasPermission(null, "clientes:gerenciar", "GARCOM")).toBe(false);
    expect(hasPermission(null, "fornecedores:ler", "GERENTE")).toBe(true);
    expect(hasPermission(null, "fornecedores:ler", "CAIXA")).toBe(false);
    expect(hasPermission(null, "pagamentos:ler", "CAIXA")).toBe(true);
    expect(hasPermission(null, "pagamentos:gerenciar", "CAIXA")).toBe(false);
    expect(hasPermission(null, "pagamentos:ler", "GARCOM")).toBe(false);
    expect(hasPermission(null, "mesas:ler", "COZINHA")).toBe(false);
    expect(hasPermission(null, "mesas:gerenciar", "GERENTE")).toBe(true);
    expect(canAccessPath("COZINHA", "/cadastros/clientes", null, visible)).toBe(false);
    expect(canAccessPath("ADMIN", "/cadastros/produtos")).toBe(false);
    expect(canAccessPath("ADMIN", "/cadastros/fornecedores", ["produtos:ler"], visible)).toBe(false);
    expect(canAccessPath("CAIXA", "/cadastros/produtos", null, visible)).toBe(true);
  });
});
