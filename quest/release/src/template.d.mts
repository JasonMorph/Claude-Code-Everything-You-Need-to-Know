// Types for template.mjs, the Practice template's assembly.
export interface Manifest {
  levels: { id: string }[];
  lessons: { id: string; level: string; page: string; check: string }[];
}

export interface PagesIndex {
  ref: string;
  pages: { path: string; title: string }[];
}

export const FORBIDDEN: readonly string[];
export function templateProblems(dir: string): string[];
export type Layout = "starter" | "lessons";
export const LAYOUTS: Record<
  Layout,
  {
    rootEntries: readonly string[];
    rootFiles: readonly string[];
    required: readonly string[];
    gitignore: string;
  }
>;
export function sourceLayout(repoRoot: string): Layout;
export function treeLayout(dir: string): Layout;
export function layoutProblems(
  dir: string,
  lessonIds?: readonly string[],
): string[];
export function importProblems(code: string): string[];
export function lessonIndex(manifest: Manifest): string;
export function progressChecklist(
  manifest: Manifest,
  pagesIndex: PagesIndex,
): string;
export function templateReadme(source: string, ref: string): string;
export function learnReadme(ref: string): string;
export function rootPackage(): Record<string, unknown>;
export function assembleTemplate(options: {
  repoRoot: string;
  outDir: string;
  inputs?: {
    learnDir?: string;
    pagesIndexFile?: string;
    releaseCourse?: string;
  };
  writeNotices?: (root: string, outFile: string) => unknown;
}): Promise<{ ref: string; layout: Layout }>;
