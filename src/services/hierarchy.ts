/** The hierarchy fields copied from a user into each of their attempts. */
export interface Hierarchy {
  unit: string | null;
  section: string | null;
  course: string | null;
  branch: string | null;
}

export function hierarchyOf(user: Partial<Hierarchy>): Hierarchy {
  return {
    unit: user.unit ?? null,
    section: user.section ?? null,
    course: user.course ?? null,
    branch: user.branch ?? null,
  };
}
