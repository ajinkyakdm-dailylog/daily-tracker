/* My Daily Tracker V3 - Offline Indian Food Database (Approximate Standard Servings) */
(function (global) {
  'use strict';

  const BASE_FOODS = [
    // Breakfast
    { id: 'poha', name: 'Poha', aliases: ['kanda poha', 'pohe', 'flattened rice'], category: 'Breakfast', defaultUnit: 'plate', servingDesc: '1 medium plate (~180g)', calories: 250, protein: 5, carbs: 46, fat: 5 },
    { id: 'upma', name: 'Upma', aliases: ['rava upma', 'suji upma'], category: 'Breakfast', defaultUnit: 'bowl', servingDesc: '1 medium bowl (~180g)', calories: 240, protein: 6, carbs: 40, fat: 6 },
    { id: 'idli', name: 'Idli', aliases: ['idlis', 'steamed idli'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium idli (~50g)', calories: 60, protein: 2, carbs: 12, fat: 0.4 },
    { id: 'dosa', name: 'Dosa', aliases: ['plain dosa', 'dosas', 'sada dosa'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium plain dosa', calories: 165, protein: 4, carbs: 28, fat: 4 },
    { id: 'masala_dosa', name: 'Masala Dosa', aliases: ['masala dosas'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium masala dosa', calories: 340, protein: 7, carbs: 50, fat: 12 },
    { id: 'medu_vada', name: 'Medu Vada', aliases: ['vada', 'udid vada', 'medu vadas'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium piece (~55g)', calories: 145, protein: 4, carbs: 16, fat: 7 },
    { id: 'besan_chilla', name: 'Besan Chilla', aliases: ['chilla', 'cheela', 'besan cheela'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium chilla (~70g)', calories: 135, protein: 6, carbs: 16, fat: 5 },
    { id: 'paratha', name: 'Paratha', aliases: ['plain paratha', 'parathas'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium plain paratha (~65g)', calories: 210, protein: 5, carbs: 30, fat: 8 },
    { id: 'aloo_paratha', name: 'Aloo Paratha', aliases: ['potato paratha', 'aloo parathas'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium stuffed paratha (~110g)', calories: 290, protein: 6, carbs: 42, fat: 11 },
    { id: 'thepla', name: 'Thepla', aliases: ['methi thepla', 'theplas'], category: 'Breakfast', defaultUnit: 'piece', servingDesc: '1 medium thepla (~45g)', calories: 130, protein: 3.5, carbs: 20, fat: 4 },

    // Main Meals
    { id: 'chapati', name: 'Chapati', aliases: ['chapatis', 'roti', 'rotis', 'phulka', 'phulkas', 'poli', 'chappati'], category: 'Main Meals', defaultUnit: 'piece', servingDesc: '1 medium chapati (~40g)', calories: 120, protein: 3.5, carbs: 22, fat: 1.5 },
    { id: 'jowar_bhakari', name: 'Jowar Bhakari', aliases: ['jowar bhakri', 'jowar roti', 'bhakari', 'bhakri'], category: 'Main Meals', defaultUnit: 'piece', servingDesc: '1 medium bhakari (~50g)', calories: 140, protein: 4, carbs: 28, fat: 1.2 },
    { id: 'bajra_bhakari', name: 'Bajra Bhakari', aliases: ['bajra bhakri', 'bajra roti', 'bajri bhakri'], category: 'Main Meals', defaultUnit: 'piece', servingDesc: '1 medium bhakari (~50g)', calories: 145, protein: 4.5, carbs: 27, fat: 2 },
    { id: 'rice', name: 'Cooked Rice', aliases: ['rice', 'steamed rice', 'white rice', 'bhat', 'chawal'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl cooked (~150g)', calories: 195, protein: 4, carbs: 43, fat: 0.4 },
    { id: 'dal', name: 'Dal', aliases: ['varan', 'toor dal', 'moong dal', 'dal tadka', 'lentils', 'daal'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150ml)', calories: 130, protein: 7, carbs: 18, fat: 3 },
    { id: 'chole', name: 'Chole', aliases: ['chana masala', 'chhole', 'chickpea curry'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 210, protein: 9, carbs: 28, fat: 7 },
    { id: 'rajma', name: 'Rajma', aliases: ['rajma masala', 'kidney beans'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 195, protein: 9, carbs: 27, fat: 5 },
    { id: 'mixed_vegetables', name: 'Mixed Vegetables', aliases: ['mix veg', 'mixed veg', 'sabzi', 'bhaji', 'veg sabzi'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 135, protein: 3.5, carbs: 16, fat: 6 },
    { id: 'palak_bhaji', name: 'Palak Bhaji', aliases: ['palak', 'spinach sabzi', 'palak sabzi'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 110, protein: 4, carbs: 10, fat: 5.5 },
    { id: 'paneer_bhaji', name: 'Paneer Bhaji', aliases: ['paneer sabzi', 'paneer bhurji', 'matar paneer', 'paneer curry'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 285, protein: 14, carbs: 11, fat: 20 },
    { id: 'khichdi', name: 'Khichdi', aliases: ['dal khichdi', 'moong dal khichdi'], category: 'Main Meals', defaultUnit: 'bowl', servingDesc: '1 bowl (~200g)', calories: 230, protein: 8, carbs: 38, fat: 5 },
    { id: 'pulao', name: 'Pulao', aliases: ['veg pulao', 'pulav', 'vegetable pulao'], category: 'Main Meals', defaultUnit: 'plate', servingDesc: '1 bowl/plate (~200g)', calories: 290, protein: 6, carbs: 48, fat: 8 },

    // Fruits
    { id: 'banana', name: 'Banana', aliases: ['bananas', 'kela', 'kele'], category: 'Fruits', defaultUnit: 'piece', servingDesc: '1 medium banana (~118g)', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
    { id: 'apple', name: 'Apple', aliases: ['apples', 'seb'], category: 'Fruits', defaultUnit: 'piece', servingDesc: '1 medium apple (~180g)', calories: 95, protein: 0.5, carbs: 25, fat: 0.3 },
    { id: 'orange', name: 'Orange', aliases: ['oranges', 'santra', 'mosambi'], category: 'Fruits', defaultUnit: 'piece', servingDesc: '1 medium orange (~130g)', calories: 62, protein: 1.2, carbs: 15, fat: 0.2 },
    { id: 'papaya', name: 'Papaya', aliases: ['papita'], category: 'Fruits', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 65, protein: 0.7, carbs: 16, fat: 0.4 },
    { id: 'guava', name: 'Guava', aliases: ['guavas', 'peru', 'amrood'], category: 'Fruits', defaultUnit: 'piece', servingDesc: '1 medium guava (~120g)', calories: 82, protein: 3, carbs: 17, fat: 1.1 },
    { id: 'watermelon', name: 'Watermelon', aliases: ['kalingad', 'tarbooz'], category: 'Fruits', defaultUnit: 'bowl', servingDesc: '1 bowl (~150g)', calories: 46, protein: 0.9, carbs: 11.5, fat: 0.2 },
    { id: 'pomegranate', name: 'Pomegranate', aliases: ['anar', 'dalimb'], category: 'Fruits', defaultUnit: 'bowl', servingDesc: '1 small bowl (~100g)', calories: 83, protein: 1.7, carbs: 19, fat: 1.2 },
    { id: 'grapes', name: 'Grapes', aliases: ['angoor', 'draksha'], category: 'Fruits', defaultUnit: 'bowl', servingDesc: '1 small bowl (~100g)', calories: 69, protein: 0.7, carbs: 18, fat: 0.2 },

    // Dairy & Protein
    { id: 'milk', name: 'Milk', aliases: ['doodh', 'toned milk', 'cow milk'], category: 'Dairy & Protein', defaultUnit: 'glass', servingDesc: '1 glass (250ml)', calories: 150, protein: 8, carbs: 12, fat: 7.5 },
    { id: 'curd', name: 'Curd', aliases: ['dahi', 'yogurt', 'yoghurt'], category: 'Dairy & Protein', defaultUnit: 'bowl', servingDesc: '1 bowl (150g)', calories: 95, protein: 5.5, carbs: 7, fat: 5 },
    { id: 'chaas', name: 'Chaas', aliases: ['buttermilk', 'taak', 'mattha'], category: 'Dairy & Protein', defaultUnit: 'glass', servingDesc: '1 glass (250ml)', calories: 55, protein: 3, carbs: 5, fat: 2 },
    { id: 'lassi', name: 'Lassi', aliases: ['sweet lassi'], category: 'Dairy & Protein', defaultUnit: 'glass', servingDesc: '1 glass (250ml)', calories: 195, protein: 6, carbs: 28, fat: 6 },
    { id: 'paneer', name: 'Paneer', aliases: ['cottage cheese', 'raw paneer'], category: 'Dairy & Protein', defaultUnit: 'serving', servingDesc: '100g paneer', calories: 265, protein: 18, carbs: 3.5, fat: 20 },
    { id: 'soy_chunks', name: 'Soy Chunks', aliases: ['soya chunks', 'soya', 'soybean chunks', 'nutrela'], category: 'Dairy & Protein', defaultUnit: 'serving', servingDesc: '50g dry soy chunks', calories: 172, protein: 26, carbs: 16, fat: 0.5 },
    { id: 'sprouts', name: 'Sprouts', aliases: ['moong sprouts', 'matki sprouts', 'mixed sprouts', 'usal'], category: 'Dairy & Protein', defaultUnit: 'bowl', servingDesc: '1 bowl (~100g)', calories: 105, protein: 8, carbs: 17, fat: 0.6 },
    { id: 'egg', name: 'Boiled Egg', aliases: ['egg', 'eggs', 'boiled eggs', 'anda'], category: 'Dairy & Protein', defaultUnit: 'piece', servingDesc: '1 large egg', calories: 75, protein: 6.3, carbs: 0.6, fat: 5.2 },
    { id: 'omelette', name: 'Egg Omelette', aliases: ['omelette', 'omlette'], category: 'Dairy & Protein', defaultUnit: 'piece', servingDesc: '1 egg omelette with oil', calories: 115, protein: 6.5, carbs: 1, fat: 9 },
    { id: 'chicken', name: 'Chicken', aliases: ['chicken breast', 'grilled chicken', 'chicken curry'], category: 'Dairy & Protein', defaultUnit: 'serving', servingDesc: '100g cooked chicken', calories: 175, protein: 27, carbs: 0, fat: 6.5 },
    { id: 'fish', name: 'Fish', aliases: ['grilled fish', 'fish curry', 'surmai', 'rohu'], category: 'Dairy & Protein', defaultUnit: 'serving', servingDesc: '100g cooked fish', calories: 155, protein: 22, carbs: 0, fat: 7 },

    // Snacks & Beverages
    { id: 'vada_pav', name: 'Vada Pav', aliases: ['vadapav', 'wada pav'], category: 'Snacks & Beverages', defaultUnit: 'piece', servingDesc: '1 vada pav', calories: 295, protein: 6, carbs: 42, fat: 11 },
    { id: 'shevpuri', name: 'Shevpuri', aliases: ['sev puri', 'sevpuri'], category: 'Snacks & Beverages', defaultUnit: 'plate', servingDesc: '1 plate (6 pieces)', calories: 280, protein: 6, carbs: 40, fat: 10 },
    { id: 'bhel', name: 'Bhel', aliases: ['bhel puri', 'bhelpuri'], category: 'Snacks & Beverages', defaultUnit: 'plate', servingDesc: '1 medium plate', calories: 245, protein: 5.5, carbs: 39, fat: 7 },
    { id: 'samosa', name: 'Samosa', aliases: ['samosas', 'aloo samosa'], category: 'Snacks & Beverages', defaultUnit: 'piece', servingDesc: '1 medium samosa', calories: 260, protein: 5, carbs: 32, fat: 13 },
    { id: 'biscuits', name: 'Biscuits', aliases: ['biscuit', 'marie biscuit', 'parle g'], category: 'Snacks & Beverages', defaultUnit: 'piece', servingDesc: '2 biscuits (~15g)', calories: 70, protein: 1, carbs: 11, fat: 2.5 },
    { id: 'peanuts', name: 'Peanuts', aliases: ['roasted peanuts', 'shengdana', 'moongfali'], category: 'Snacks & Beverages', defaultUnit: 'handful', servingDesc: '1 handful (~30g)', calories: 170, protein: 7.5, carbs: 5, fat: 14 },
    { id: 'almonds', name: 'Almonds', aliases: ['almond', 'badam'], category: 'Snacks & Beverages', defaultUnit: 'piece', servingDesc: '5 almonds (~6g)', calories: 35, protein: 1.3, carbs: 1.3, fat: 3 },
    { id: 'tea', name: 'Tea', aliases: ['chai', 'masala chai', 'milk tea'], category: 'Snacks & Beverages', defaultUnit: 'cup', servingDesc: '1 cup with milk & sugar', calories: 90, protein: 2, carbs: 14, fat: 3 },
    { id: 'coffee', name: 'Coffee', aliases: ['milk coffee', 'filter coffee'], category: 'Snacks & Beverages', defaultUnit: 'cup', servingDesc: '1 cup with milk & sugar', calories: 105, protein: 2.5, carbs: 15, fat: 3.5 },
    { id: 'sugar', name: 'Sugar', aliases: ['white sugar', 'shakkar'], category: 'Snacks & Beverages', defaultUnit: 'tsp', servingDesc: '1 teaspoon (~5g)', calories: 20, protein: 0, carbs: 5, fat: 0 }
  ];

  const MEAL_CATEGORIES = [
    'Breakfast',
    'Lunch',
    'Evening Snack',
    'Dinner',
    'Other Snacks',
    'Beverages'
  ];

  global.MDT_FOOD_DB = {
    BASE_FOODS,
    MEAL_CATEGORIES
  };
})(window);
