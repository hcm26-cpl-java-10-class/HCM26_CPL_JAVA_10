import { describe, expect, it } from "vitest";
import { toTeamConstraintsValues, validateTeamConstraints } from "./team-constraints.utils";

function values(allowMultiRole: boolean) {
  return { minMembers: "3", maxMembers: "3", roleQuotas: { pm: "1", ba: "1", dev: "2", qa: "1" }, allowMultiRole };
}

describe("Template team constraints", () => {
  it("defaults a new template to one PM without rewriting saved legacy values", () => {
    expect(toTeamConstraintsValues(null).roleQuotas.pm).toBe("1");
    const saved = { minMembers: 3, maxMembers: 3, roleQuotas: { pm: 2, ba: 0, dev: 0, qa: 0 }, allowMultiRole: true };
    expect(toTeamConstraintsValues(saved).roleQuotas.pm).toBe("2");
    expect(saved.roleQuotas.pm).toBe(2);
  });

  it.each(["0", "2", "1.5"])("rejects a PM quota of %s", pm => {
    expect(validateTeamConstraints({ ...values(true), roleQuotas: { ...values(true).roleQuotas, pm } })["roleQuotas.pm"])
      .toEqual(["PM quota is fixed at 1"]);
  });

  it("allows overlapping role requirements when members may hold multiple roles", () => {
    expect(validateTeamConstraints(values(true))).toEqual({});
  });

  it("rejects too many required role assignments in single-role mode", () => {
    expect(validateTeamConstraints(values(false)).roleQuotas).toBeDefined();
  });

  it("still requires enough distinct people for each role in multi-role mode", () => {
    const input = values(true);
    input.roleQuotas.dev = "4";
    expect(validateTeamConstraints(input)["roleQuotas.dev"]).toBeDefined();
  });
});
