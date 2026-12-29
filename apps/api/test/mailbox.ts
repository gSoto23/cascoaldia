/** The mail of the local system, read through the address of Mailpit. */
export async function readMail(mailUrl: string, to: string): Promise<string[]> {
  const query = encodeURIComponent(`to:"${to}"`);
  const found = await fetch(`${mailUrl}/api/v1/search?query=${query}`);
  const { messages } = (await found.json()) as { messages: { ID: string }[] };
  return Promise.all(
    messages.map(async ({ ID }) => {
      const message = await fetch(`${mailUrl}/api/v1/message/${ID}`);
      return ((await message.json()) as { Text: string }).Text;
    }),
  );
}
