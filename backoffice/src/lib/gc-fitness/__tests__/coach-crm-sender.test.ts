// coach-crm-sender.test.ts — quién firma los mensajes del CRM (#584): primer nombre del
// display name de Firebase Auth; sin él (o si la lectura falla), el heurístico del email
// sin dígitos («Soy Manuherrera8 de Corvo» era el bug).

const mockGetUser = jest.fn();
jest.mock("@/lib/firebase/gc-fitness-admin", () => ({
  gcFitnessAuth: () => ({ getUser: (uid: string) => mockGetUser(uid) }),
}));

import { resolveCoachCrmSenderName } from "@/lib/gc-fitness/coach-crm-sender";

const ADMIN = { uid: "u-1", email: "manuherrera8@gmail.com" };

beforeEach(() => jest.clearAllMocks());

describe("resolveCoachCrmSenderName", () => {
  it("takes the first word of the Auth display name", async () => {
    const getUser = jest.fn().mockResolvedValue({ displayName: "Manu Herrera" });
    await expect(resolveCoachCrmSenderName(ADMIN, getUser)).resolves.toBe("Manu");
    expect(getUser).toHaveBeenCalledWith("u-1");
  });

  it("trims a padded display name", async () => {
    await expect(resolveCoachCrmSenderName(ADMIN, async () => ({ displayName: "  Fede   Bustos " }))).resolves.toBe("Fede");
  });

  it.each([undefined, null, "", "   "])("display name %p → email fallback without digits", async (displayName) => {
    await expect(resolveCoachCrmSenderName(ADMIN, async () => ({ displayName }))).resolves.toBe("Manuherrera");
  });

  it("a failing lookup falls back to the email heuristic", async () => {
    const getUser = jest.fn().mockRejectedValue(new Error("auth/user-not-found"));
    await expect(resolveCoachCrmSenderName(ADMIN, getUser)).resolves.toBe("Manuherrera");
  });

  it("an all-digit local part falls back to the raw email rather than nothing", async () => {
    await expect(resolveCoachCrmSenderName({ uid: "u", email: "42@x.com" }, async () => ({}))).resolves.toBe("42@x.com");
  });

  it("uses the Admin SDK by default", async () => {
    mockGetUser.mockResolvedValue({ displayName: "Manu Herrera" });
    await expect(resolveCoachCrmSenderName(ADMIN)).resolves.toBe("Manu");
    expect(mockGetUser).toHaveBeenCalledWith("u-1");
  });
});
