import os
from PIL import Image

def generate_sample(directory, output_filename):
    valid_extensions = ('.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp')
    image_files = [f for f in os.listdir(directory) if f.lower().endswith(valid_extensions)]
    image_files.sort()
    
    if not image_files:
        print("No image files found.")
        return

    a4_width, a4_height = 595, 842
    dpi = 300
    px_w = int(a4_width * dpi / 72)
    px_h = int(a4_height * dpi / 72)
    
    margin_px = int(15 * dpi / 72)
    spacing_px = int(10 * dpi / 72)
    cols, rows = 2, 2
    
    px_slot_w = (px_w - 2 * margin_px - (cols - 1) * spacing_px) // cols
    px_slot_h = (px_h - 2 * margin_px - (rows - 1) * spacing_px) // rows
    
    sample_images = []
    # Just take the first 4 images
    for filename in image_files[:4]:
        img_path = os.path.join(directory, filename)
        try:
            img = Image.open(img_path)
            if img.mode != 'RGB':
                img = img.convert('RGB')
            
            img_w, img_h = img.size
            ratio = min(px_slot_w / img_w, px_slot_h / img_h)
            img = img.resize((int(img_w * ratio), int(img_h * ratio)), Image.Resampling.LANCZOS)
            sample_images.append(img)
        except:
            continue

    if sample_images:
        page = Image.new('RGB', (px_w, px_h), (255, 255, 255))
        for idx, img in enumerate(sample_images):
            col, row = idx % cols, idx // cols
            slot_x = margin_px + col * (px_slot_w + spacing_px)
            slot_y = margin_px + row * (px_slot_h + spacing_px)
            x = slot_x + (px_slot_w - img.width) // 2
            y = slot_y + (px_slot_h - img.height) // 2
            page.paste(img, (x, y))
        
        page.save(output_filename, resolution=dpi, quality=95)
        print(f"Sample created: {output_filename}")

if __name__ == "__main__":
    generate_sample(".", "Sample 1.pdf")
