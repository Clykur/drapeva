import { describe, it, expect } from "vitest";
import {
  COLLECTION_AUTOPLAY_MS,
  SIGNATURE_COLLECTIONS,
} from "@/components/home/collection-showcase/collections-data";
import {
  getTransitionDirection,
  getWrappedCollectionIndex,
  shouldPauseRotation,
} from "@/components/home/collection-showcase/use-auto-rotate-collection";

describe("Collection Showcase configuration and rotation helpers", () => {
  it("uses 5 second autoplay interval and preserves all 4 signature collections", () => {
    expect(COLLECTION_AUTOPLAY_MS).toBe(5000);
    expect(SIGNATURE_COLLECTIONS).toHaveLength(4);
    expect(SIGNATURE_COLLECTIONS.map((c) => c.id)).toEqual([
      "kanjivaram",
      "banarasi",
      "organza",
      "cotton-silk",
    ]);

    for (const item of SIGNATURE_COLLECTIONS) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.tagline.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.feel.length).toBeGreaterThan(0);
      expect(item.occasion.length).toBeGreaterThan(0);
      expect(item.image).toMatch(/^\/images\/saree_.*\.png$/);
    }
  });

  it("wraps collection indices cleanly in both directions", () => {
    expect(getWrappedCollectionIndex(0, 1, 4)).toBe(1);
    expect(getWrappedCollectionIndex(3, 1, 4)).toBe(0);
    expect(getWrappedCollectionIndex(0, -1, 4)).toBe(3);
    expect(getWrappedCollectionIndex(2, -1, 4)).toBe(1);
    expect(getWrappedCollectionIndex(0, 1, 0)).toBe(0);
  });

  it("computes directional transitions including wrap-around", () => {
    expect(getTransitionDirection(0, 1, 4)).toBe(1);
    expect(getTransitionDirection(2, 1, 4)).toBe(-1);
    expect(getTransitionDirection(3, 0, 4)).toBe(1);
    expect(getTransitionDirection(0, 3, 4)).toBe(-1);
  });

  it("pauses rotation whenever any interaction or visibility pause signal is active", () => {
    const activeBase = {
      isUserPaused: false,
      isSelectorHovered: false,
      isStageHovered: false,
      isFocusPaused: false,
      isInteractionCooldown: false,
      isInView: true,
      isDocumentHidden: false,
    };

    expect(shouldPauseRotation(activeBase)).toBe(false);
    expect(shouldPauseRotation({ ...activeBase, isUserPaused: true })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isSelectorHovered: true })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isStageHovered: true })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isFocusPaused: true })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isInteractionCooldown: true })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isInView: false })).toBe(true);
    expect(shouldPauseRotation({ ...activeBase, isDocumentHidden: true })).toBe(true);
  });
});
