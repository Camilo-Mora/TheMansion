from PIL import Image
import os

try:
    # Try to open the generated PDF
    with Image.open("TheMansion_Images_Grid.pdf") as img:
        # Save the first frame (page 1)
        img.save("Sample 1.pdf")
        print("Successfully extracted Page 1 as Sample 1.pdf")
except Exception as e:
    print(f"Error extracting with Pillow: {e}")
    # Fallback: Regenerate just the first page
    print("Falling back to regeneration...")
    # (I'll handle fallback if this fails)
