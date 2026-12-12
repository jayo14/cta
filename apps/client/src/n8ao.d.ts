declare module 'n8ao' {
  export class N8AOPostPass {
    constructor(scene: unknown, camera: unknown, width?: number, height?: number);
    configuration: Record<string, any>;
    setQualityMode(mode: string): void;
    setSize(w: number, h: number): void;
    [k: string]: any;
  }
}
