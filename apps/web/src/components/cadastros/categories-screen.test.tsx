import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoriesScreen } from "@/components/cadastros/categories-screen";
import { ToastProvider } from "@/components/ui/toast";
import { createCategory, listCategories, type Category } from "@/lib/api";

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({
    role: "ADMIN",
    permissions: null,
    user: { id: "u1", name: "Admin Pizzaria", email: "admin@teste.local" },
    companies: [{ id: "c1", name: "Pizzaria Bella Napoli", role: "ADMIN" }],
    activeCompanyId: "c1",
    status: "authenticated",
  }),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listCategories: vi.fn(),
    getCategory: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    setCategoryStatus: vi.fn(),
  };
});

const initial: Category = {
  id: "cat-1",
  name: "Pizzas",
  sortOrder: 1,
  active: true,
  createdAt: "2026-03-01T15:00:00.000Z",
  updatedAt: "2026-03-01T15:00:00.000Z",
};

function renderScreen() {
  return render(
    <ToastProvider>
      <CategoriesScreen />
    </ToastProvider>,
  );
}

describe("cadastro de categorias", () => {
  const rows: Category[] = [];

  beforeEach(() => {
    rows.splice(0, rows.length, { ...initial });
    vi.mocked(listCategories).mockImplementation(async () => ({
      data: [...rows],
      meta: { page: 1, pageSize: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
    }));
    vi.mocked(createCategory).mockImplementation(async (input) => {
      const created: Category = {
        id: "cat-2",
        name: input.name,
        sortOrder: input.sortOrder ?? 0,
        active: true,
        createdAt: "2026-03-02T15:00:00.000Z",
        updatedAt: "2026-03-02T15:00:00.000Z",
      };
      rows.push(created);
      return created;
    });
  });

  it("lista, cria e mostra a categoria nova", async () => {
    const user = userEvent.setup();
    renderScreen();
    expect(await screen.findByRole("table", { name: "Categorias da empresa" })).toBeInTheDocument();
    expect(screen.getAllByText("Pizzas").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Nova categoria" }));
    const dialog = await screen.findByRole("dialog", { name: "Nova categoria" });
    await user.type(screen.getByLabelText("Nome"), "Bebidas");
    const order = screen.getByLabelText("Ordem");
    await user.clear(order);
    await user.type(order, "2");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(createCategory).toHaveBeenCalledWith({ name: "Bebidas", sortOrder: 2 });
    expect(await screen.findAllByText("Bebidas")).not.toHaveLength(0);
  });
});
