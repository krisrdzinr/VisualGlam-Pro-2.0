
import { GoogleGenAI } from "@google/genai";
import { AspectRatio } from "../types";

// Using the recommended flash image model for perspective transformation and editing.
const MODEL_NAME = 'gemini-2.5-flash-image';

export const transformImagePerspective = async (
  base64Image: string, 
  angleName: string, 
  lightingName: string,
  angleDescription?: string, 
  lightingDescription?: string,
  customPrompt?: string,
  aspectRatio: AspectRatio = "1:1",
  faceConsistency: boolean = false,
  highRes: boolean = false
): Promise<string> => {
  // Always create a new instance right before the call to ensure the latest API key is used.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const base64Data = base64Image.split(',')[1] || base64Image;
  const mimeType = base64Image.split(';')[0].split(':')[1] || 'image/png';

  // Supported values for gemini-2.5-flash-image: "1:1", "3:4", "4:3", "9:16", "16:9"
  let configAspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9" = "1:1";
  if (["1:1", "3:4", "4:3", "9:16", "16:9"].includes(aspectRatio)) {
    configAspectRatio = aspectRatio as any;
  } else if (aspectRatio === "4:5") {
    configAspectRatio = "3:4"; // Closest approximation
  }

  const ratioInstruction = aspectRatio === "original" 
    ? "Maintain the original aspect ratio and framing of the input image."
    : `Adjust the composition to fit a ${aspectRatio} aspect ratio perfectly.`;

  const faceConsistencyInstruction = faceConsistency 
    ? "CRITICAL: The subject's face must remain exactly as it is in the reference image. Do not modify facial features, skin texture, or unique identifiers. Ensure the lighting reflects the new environment while preserving the core identity."
    : "";

  const highResInstruction = highRes
    ? `ULTRA ENHANCEMENT: Perform a master upscale to 8K UHD quality across the entire result. Enhance every texture, including skin, hair, and clothing, to a photorealistic standard. Remove noise and blur. The final render must look like a high-end RAW cinematic frame with volumetric lighting, crisp edges, and HDR-level depth and clarity.`
    : "";

  const prompt = `You are a world-class digital cinematographer. Re-imagine the attached image based on these professional studio settings:

CORE PERSPECTIVE:
- Camera Angle: "${angleName}" - ${angleDescription || 'Adjust the 3D perspective to match this angle.'}
- Lighting & Atmosphere: "${lightingName}" - ${lightingDescription || 'Apply this lighting to the whole scene.'}
${customPrompt ? `- Creative Directives: "${customPrompt}"` : ''}

TECHNICAL REQUIREMENTS:
- ${ratioInstruction}
- ${faceConsistencyInstruction}
- ${highResInstruction}
- Maintain the subject's core appearance and outfit.
- Return the transformed image as the primary output.`;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: mimeType,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: configAspectRatio
        }
      }
    });

    let transformedUrl = '';
    
    if (response.candidates?.[0]?.content?.parts) {
      // Nano banana series models can return multiple parts; find the one containing inlineData.
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          transformedUrl = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
          break;
        }
      }
    }

    if (!transformedUrl) {
      throw new Error("Transformation failed: No image data returned by the model.");
    }

    return transformedUrl;
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    
    const errorMessage = error.message || "";
    if (errorMessage.includes("429") || errorMessage.includes("quota") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
      throw new Error("QUOTA_EXCEEDED");
    }

    throw new Error(error.message || "An unexpected error occurred during the render.");
  }
};
