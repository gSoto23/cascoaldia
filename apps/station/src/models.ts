import { InferenceSession, Tensor } from 'onnxruntime-node';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

/** The exact files that were reviewed. They are not in the repository: see docs/estacion.md. */
const FILES = {
  'ppe_rfdetr_small_v1.onnx': 'bda7b9bc61290d315ad37fb272e50b0c97d37cd678b6083a77fa662f3ab45670',
  'ppe_head_cls_v1.onnx': 'a741e51e698a02d1611cd86bf7cbc0badc1784e0ac607791f124c5d203048c38',
  'face_detection_yunet_2023mar.onnx':
    '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
  'face_recognition_sface_2021dec.onnx':
    '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79',
};

export async function loadModel(name: keyof typeof FILES): Promise<InferenceSession> {
  const file = await readFile(new URL(`../models/${name}`, import.meta.url));
  if (createHash('sha256').update(file).digest('hex') !== FILES[name]) {
    throw new Error(`${name} is not the file that was reviewed`);
  }
  // Without the notes about how each file was made.
  return InferenceSession.create(file, { logSeverityLevel: 3 });
}

/** One picture in, and every answer of the model by its name. */
export async function run(
  model: InferenceSession,
  picture: Float32Array,
  shape: number[],
): Promise<Partial<Record<string, Float32Array>>> {
  const [input = ''] = model.inputNames;
  const answers = await model.run({ [input]: new Tensor('float32', picture, shape) });
  return Object.fromEntries(
    Object.entries(answers).map(([name, { data }]) => [name, data as Float32Array]),
  );
}
