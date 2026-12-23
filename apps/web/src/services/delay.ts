export async function delay(): Promise<void> {
  const ms = 20 + Math.floor(Math.random() * 21);
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
