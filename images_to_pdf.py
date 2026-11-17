import os
from PIL import Image

def create_images_pdf(directory, output_filename):
    valid_extensions = ('.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp')
    image_files = [f for f in os.listdir(directory) if f.lower().endswith(valid_extensions)]
    image_files.sort()
    
    if not image_files:
        print("No image files found.")
        return

    # A4 size in points
    a4_width, a4_height = 595, 842
    dpi = 300  # High quality for printing
    px_w = int(a4_width * dpi / 72)
    px_h = int(a4_height * dpi / 72)
    
    # Grid settings (2x2) - Minimal margins to maximize image size
    margin_px = int(15 * dpi / 72)  # Small margin
    spacing_px = int(10 * dpi / 72) # Small spacing
    cols = 2
    rows = 2
    
    px_slot_w = (px_w - 2 * margin_px - (cols - 1) * spacing_px) // cols
    px_slot_h = (px_h - 2 * margin_px - (rows - 1) * spacing_px) // rows
    
    pages = []
    current_page_images = []
    
    for i, filename in enumerate(image_files):
        img_path = os.path.join(directory, filename)
        try:
            img = Image.open(img_path)
            if img.mode != 'RGB':
                img = img.convert('RGB')
            
            # Calculate scaling factor to fit slot while maintaining aspect ratio
            img_w, img_h = img.size
            ratio = min(px_slot_w / img_w, px_slot_h / img_h)
            new_size = (int(img_w * ratio), int(img_h * ratio))
            
            # Use Resampling.LANCZOS for high quality scaling (up or down)
            img = img.resize(new_size, Image.Resampling.LANCZOS)
            current_page_images.append(img)
            
        except Exception as e:
            print(f"Skipping {filename}: {e}")
            continue
            
        if len(current_page_images) == 4 or i == len(image_files) - 1:
            page = Image.new('RGB', (px_w, px_h), (255, 255, 255))
            for idx, img in enumerate(current_page_images):
                col = idx % cols
                row = idx // cols
                
                # Calculate top-left of slot
                slot_x = margin_px + col * (px_slot_w + spacing_px)
                slot_y = margin_px + row * (px_slot_h + spacing_px)
                
                # Center image in slot
                x = slot_x + (px_slot_w - img.width) // 2
                y = slot_y + (px_slot_h - img.height) // 2
                
                page.paste(img, (x, y))
            
            pages.append(page)
            current_page_images = []

    if pages:
        # Save with high quality
        pages[0].save(output_filename, save_all=True, append_images=pages[1:], resolution=dpi, quality=95)
        print(f"PDF created successfully: {output_filename}")

    else:
        print("No pages created.")

if __name__ == "__main__":
    create_images_pdf(".", "TheMansion_Images_Grid.pdf")
