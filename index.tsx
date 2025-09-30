import React, { useEffect, useState } from "react";
import { Button, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { FlatList, GestureHandlerRootView } from "react-native-gesture-handler";

import { addTodo, getAllTodos, getDBVersion, getSQLiteVersion, migrateDB, updateTodoStatus } from "@/lib/db";
import { TodoItem, uuid } from "@/lib/types";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

function ListItem({ todoItem, toggleTodo }: { todoItem: TodoItem; toggleTodo: (id: uuid) => void }) {

  const handlePress = (id: uuid) => {
    console.log(`Todo item with id ${id} marked as complete.`);
    toggleTodo(id);
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {!todoItem.done ? (
        <>
          <Text style={styles.item}>{todoItem.text}</Text>
          <Button title="Concluir" onPress={() => { handlePress(todoItem.id) }} color="green" />
        </>
      ) : (
        <Text style={styles.itemdone}>{todoItem.text}</Text>
      )}
    </View>
  );
}

enum FilterOptions {
  All = "all",
  Pending = "pending",
  Done = "done"
}

function TodosFilter({ selectedValue, setFilter }: { selectedValue: FilterOptions, setFilter: (value: FilterOptions) => void }) {
  return (
    <View style={filterStyles.filterMenu}>
      <TouchableOpacity
        style={[filterStyles.button, filterStyles.buttonAll, selectedValue === FilterOptions.All && filterStyles.buttonAllSelected]}
        onPress={() => setFilter(FilterOptions.All)}
      >
        <Text style={[filterStyles.label, filterStyles.buttonAllLabel, selectedValue === FilterOptions.All && filterStyles.buttonAllSelectedLabel]}>Todos</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[filterStyles.button, filterStyles.buttonPending, selectedValue === FilterOptions.Pending && filterStyles.buttonPendingSelected]}
        onPress={() => setFilter(FilterOptions.Pending)}
      >
        <Text style={[filterStyles.label, filterStyles.buttonPendingLabel, selectedValue === FilterOptions.Pending && filterStyles.buttonPendingSelectedLabel]}>Pendentes</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[filterStyles.button, filterStyles.buttonDone, selectedValue === FilterOptions.Done && filterStyles.buttonDoneSelected]}
        onPress={() => setFilter(FilterOptions.Done)}
      >
        <Text style={[filterStyles.label, filterStyles.buttonDoneLabel, selectedValue === FilterOptions.Done && filterStyles.buttonDoneSelectedLabel]}>Concluídos</Text>
      </TouchableOpacity>
    </View>
  );
}

function AddTodoForm({ addTodoHandler }: { addTodoHandler: (text: string) => void }) {
  const [text, setText] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handlePress = async () => {
    const trimmedText = text.trim();
    if (trimmedText.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await addTodoHandler(trimmedText);
      setText("");
      Keyboard.dismiss();
    } catch (error) {
      // O erro já é tratado no addTodoHandler
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={{ width: "100%", marginTop: 10, paddingHorizontal: 20, alignItems: "center" }}>
      <TextInput
        value={text}
        onChangeText={setText}
        style={styles.textInput}
        placeholder="O que você precisa fazer?"
        placeholderTextColor="#000"
        onSubmitEditing={handlePress}
        returnKeyType="done"
        editable={!isSubmitting}
      />
    </View>
  );
}

function Footer() {
  const db = useSQLiteContext();

  const [sqliteVersion, setSqliteVersion] = useState<string>("");
  const [dbVersion, setDBVersion] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function setup() {
      try {
        setIsLoading(true);
        const [sqliteVersionResult, dbVersionResult] = await Promise.all([
          getSQLiteVersion(db),
          getDBVersion(db)
        ]);

        setSqliteVersion(sqliteVersionResult?.['sqlite_version()'] || 'unknown');
        setDBVersion(dbVersionResult?.['user_version']?.toString() || 'unknown');
      } catch (error) {
        console.error("Error loading version info:", error);
        setSqliteVersion('error');
        setDBVersion('error');
      } finally {
        setIsLoading(false);
      }
    }

    setup();
  }, [db]);

  return (
    <View>
      <Text style={{padding: 20}}>
        {isLoading 
          ? "Carregando versões..." 
          : `SQLite version: ${sqliteVersion} / DBVersion: ${dbVersion}`
        }
      </Text>
    </View>
  );
}

function TodoList() {
  
  const [todos, setTodos] = React.useState<TodoItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const db = useSQLiteContext();
  
  const loadTodos = async () => {
    try {
      setIsLoading(true);
      const result = await getAllTodos(db);
      setTodos(result);
    } catch (error) {
      console.error("Erro ao carregar todos:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTodos();
  }, [db]);

  const [filter, setFilter] = React.useState<FilterOptions>(FilterOptions.All);

  const addTodoHandler = async (text: string) => {
    try {
      await addTodo(db, text);
      await loadTodos();
    } catch (error) {
      console.error("Erro ao adicionar todo:", error);
      throw error; // Propaga o erro para o formulário
    }
  };

  const toggleTodo = async (id: uuid) => {
    try {
      const todo = todos.find(t => t.id === id);
      if (todo) {
        await updateTodoStatus(db, id, !todo.done);
        await loadTodos();
      }
    } catch (error) {
      console.error("Erro ao atualizar todo:", error);
    }
  };

  const filteredTodos = React.useMemo(() => {
    const filtered = todos.filter(todo => {
      switch (filter) {
        case FilterOptions.All:
          return true;
        case FilterOptions.Pending:
          return !todo.done;
        case FilterOptions.Done:
          return todo.done;
        default:
          return true;
      }
    });

    return filtered.sort((a, b) => {
      const aDate = a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt || 0);
      const bDate = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt || 0);
      return bDate.getTime() - aDate.getTime(); // Mais recentes primeiro
    });
  }, [todos, filter]);

  return (
    <GestureHandlerRootView style={styles.container}>
      <Text style={{ fontSize: 32, fontWeight: "bold", marginTop: 20 }}>
        TODO List
      </Text>
      <AddTodoForm addTodoHandler={addTodoHandler} />
      <TodosFilter selectedValue={filter} setFilter={setFilter} />
      
      {isLoading ? (
        <Text style={{ textAlign: "center", padding: 20 }}>Carregando tarefas...</Text>
      ) : (
        <FlatList
          style={styles.list}
          data={filteredTodos}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ListItem todoItem={item} toggleTodo={toggleTodo} />
          )}
          ListEmptyComponent={
            <Text style={{ textAlign: "center", padding: 20, color: "#666" }}>
              {todos.length === 0 
                ? "Nenhuma tarefa cadastrada" 
                : filter === FilterOptions.Pending 
                  ? "Nenhuma tarefa pendente" 
                  : "Nenhuma tarefa concluída"
              }
            </Text>
          }
        />
      )}
    </GestureHandlerRootView>
  );
}

export default function Index() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
        <SQLiteProvider databaseName="todos.db" onInit={migrateDB}>
          <TodoList />
          <Footer />
        </SQLiteProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      alignContent: "center",
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "white",
    },
    textInput: {
      width: "100%",
      borderColor: "black",
      borderWidth: 1,
      margin: 10,
      padding: 10,
      borderRadius: 50,
    },
    item: {
      padding: 10,
      fontSize: 18,
      height: 44,
    },
    itemdone: {
      padding: 10,
      fontSize: 18,
      height: 44,
      textDecorationLine: "line-through",
    },
    list: {
      width: "100%",
      backgroundColor: "white",
      padding: 10,
      marginTop: 20,
    },
  });

  const filterStyles = StyleSheet.create({
    filterMenu: {
      flexDirection: "row",
      justifyContent: "space-between",
      width: "100%",
      paddingHorizontal: 20,
      marginTop: 10
    },

    button: {
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 50,
      alignSelf: 'flex-start',
      marginHorizontal: '1%',
      marginBottom: 6,
      minWidth: '28%',
      textAlign: 'center',
    },

    label: {
      fontSize: 14,
      fontWeight: '500',
      textAlign: 'center',
    },

    buttonAll: {
      backgroundColor: 'lightgreen',
    },
    buttonAllSelected: {
      backgroundColor: 'darkgreen',
    },

    buttonAllLabel: {
      color: 'darkgreen',
    },

    buttonAllSelectedLabel: {
      color: 'lightgreen',
    },

    buttonPending: {
      backgroundColor: 'oldlace',
    },
    buttonPendingSelected: {
      backgroundColor: 'coral',
    },

    buttonPendingLabel: {
      color: 'coral',
    },
    buttonPendingSelectedLabel: {
      color: 'oldlace',
    },

    buttonDone: {
      backgroundColor: 'lightblue',
    },
    buttonDoneSelected: {
      backgroundColor: 'royalblue',
    },
    buttonDoneLabel: {
      color: 'royalblue',
    },
    buttonDoneSelectedLabel: {
      color: 'lightblue',
    },

    selectedLabel: {
      color: 'white',
    },
  });