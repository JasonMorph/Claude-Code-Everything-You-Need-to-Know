/** The course the Local app plays. */
export declare const LIVE_COURSE: string;
/** The tree's marker: the course it holds and every path it copied. */
export declare const MARKER: string;
/** The repository's own course paths the tree holds the course's in place of. */
export declare const REPLACED: readonly string[];
/** Assembles the tree at `out` (build/live by default). */
export declare function assembleLiveTree(options: {
  repoRoot: string;
  course?: string;
  out?: string;
  tag?: string;
}): { tree: string; copied: number; removed: number };
