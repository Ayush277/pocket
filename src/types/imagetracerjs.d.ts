declare module "imagetracerjs" {
  const ImageTracer: { imagedataToSVG(data: ImageData, options?: Record<string, number | boolean | string>): string };
  export default ImageTracer;
}
