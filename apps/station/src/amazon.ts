import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

/** Only to compare both ways in the test page. It uses the AWS session of who runs it. */
function aws(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'aws',
      [...args, '--region', 'us-east-1', '--output', 'json'],
      { timeout: 20_000 },
      (error, output, problem) => {
        if (error) reject(new Error(`AWS did not answer. ${problem.trim().slice(0, 300)}`));
        else resolve(output);
      },
    );
  });
}

/**
 * From 0 to 100. Undefined when a picture has no face.
 * Amazon may keep the pictures: production needs the AI opt-out of the account first.
 */
export async function compareWithAmazon(one: Buffer, other: Buffer): Promise<number | undefined> {
  const bytes = async (file: Buffer) => ({
    Bytes: (await sharp(file).rotate().jpeg({ quality: 90 }).toBuffer()).toString('base64'),
  });
  const input = {
    SourceImage: await bytes(one),
    TargetImage: await bytes(other),
    SimilarityThreshold: 0,
  };
  // The command only reads this from a file. Nobody else can open the folder, and it goes at once.
  const folder = await mkdtemp(join(tmpdir(), 'radarepp-'));
  try {
    const file = join(folder, 'pictures.json');
    await writeFile(file, JSON.stringify(input), { mode: 0o600 });
    const answer = JSON.parse(
      await aws(['rekognition', 'compare-faces', '--cli-input-json', `file://${file}`]),
    ) as { FaceMatches: { Similarity: number }[] };
    return answer.FaceMatches[0]?.Similarity;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
