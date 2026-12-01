import { type CategoryKind, isPnlClassAllowed, type PnlClass } from '@financepilot/contracts';

export type CategoryRuleViolation =
  | 'PARENT_KIND_MISMATCH'
  | 'PARENT_DEPTH_EXCEEDED'
  | 'PARENT_ARCHIVED'
  | 'CATEGORY_HAS_CHILDREN'
  | 'PNL_CLASS_INCOMPATIBLE'
  | 'SYSTEM_CATEGORY_NOT_DELETABLE'
  | 'CATEGORY_IN_USE';

interface CategoryShape {
  id: string;
  kind: CategoryKind;
  parentId: string | null;
  archived: boolean;
}

/**
 * Une catégorie peut avoir un parent (un seul niveau de sous-catégories, §4.8) :
 * même nature, parent lui-même de premier niveau et actif ; une catégorie qui a déjà des
 * sous-catégories ne peut pas devenir elle-même une sous-catégorie.
 */
export function checkParent(input: {
  child: { id: string | null; kind: CategoryKind; hasChildren: boolean };
  parent: CategoryShape;
}): CategoryRuleViolation | null {
  const { child, parent } = input;
  if (parent.kind !== child.kind) return 'PARENT_KIND_MISMATCH';
  if (parent.parentId !== null || parent.id === child.id || child.hasChildren)
    return 'PARENT_DEPTH_EXCEEDED';
  if (parent.archived) return 'PARENT_ARCHIVED';
  return null;
}

export function checkPnlClass(
  kind: CategoryKind,
  pnlClass: PnlClass,
): CategoryRuleViolation | null {
  return isPnlClassAllowed(kind, pnlClass) ? null : 'PNL_CLASS_INCOMPATIBLE';
}

/**
 * Suppression définitive : uniquement une catégorie personnalisée, sans sous-catégorie et utilisée
 * par aucune transaction. Sinon : archivage.
 */
export function checkDeletion(input: {
  isSystem: boolean;
  hasChildren: boolean;
  inUse: boolean;
}): CategoryRuleViolation | null {
  if (input.isSystem) return 'SYSTEM_CATEGORY_NOT_DELETABLE';
  if (input.hasChildren) return 'CATEGORY_HAS_CHILDREN';
  if (input.inUse) return 'CATEGORY_IN_USE';
  return null;
}
