import { expect, type Page } from '@playwright/test';
import type { Lesson } from '@radarepp/schema';

/** Does what a lesson asks, with a mistake first where one is possible. */
export async function practice(page: Page, { activity, doTip }: Lesson) {
  if (!activity) return;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  if (activity.kind === 'choose') {
    const options = [...activity.options].sort((a, b) => Number(a.right) - Number(b.right));
    for (const { text, then } of [options[0], options.at(-1)].filter((one) => one !== undefined)) {
      await expect(page.getByText(doTip)).toBeHidden();
      await button(text).click();
      await expect(page.getByText(then)).toBeVisible();
    }
  } else if (activity.kind === 'find') {
    for (const { name, then } of activity.spots) {
      await button(name).click();
      await expect(page.getByText(then)).toBeVisible();
    }
  } else if (activity.kind === 'sort') {
    const [first] = activity.items;
    if (!first) return;
    await button(activity.groups[first.group === 0 ? 1 : 0] ?? '').click();
    // What was wrong comes back at the end.
    for (const { text, group, then } of [...activity.items.slice(1), first]) {
      await expect(page.locator('.card-item')).toHaveText(text);
      await button(activity.groups[group] ?? '').click();
      await expect(page.getByText(then)).toBeVisible();
    }
  } else {
    await button(activity.steps[1] ?? '').click();
    await expect(page.getByText('Todavía no. Hay algo que va antes.')).toBeVisible();
    for (const step of activity.steps) await button(step).click();
    await expect(page.getByText(activity.then)).toBeVisible();
  }
  await expect(page.getByText(doTip)).toBeVisible();
}
