export type DagBranch = string | { score: number };

export interface DagNode {
  id: string;
  ask: string;
  yes: DagBranch;
  no: DagBranch;
}

export interface DagOptions {
  name: string;
  nodes: DagNode[];
  threshold?: number;
}

export interface DagStep {
  id: string;
  ask: string;
  answer: "yes" | "no";
  rationale: string;
}

export function dagStart(nodes: DagNode[]): DagNode {
  if (nodes.length === 0) {
    throw new Error("toFollowDag needs at least one node");
  }
  return nodes[0]!;
}

export function nextDagNode(
  nodes: DagNode[],
  branch: DagBranch,
): DagNode | { score: number } {
  if (typeof branch !== "string") return branch;
  const node = nodes.find((item) => item.id === branch);
  if (!node) throw new Error(`DAG node "${branch}" is not defined`);
  return node;
}
